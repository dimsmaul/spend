import { supabase } from "@/lib/supabase";
import type { Transaction, TransactionType } from "@/types";
import type { CreateTransactionParams, UpdateTransactionParams } from "../types";
import { adjustNumeric, fail } from "@/lib/api/atomic";
import { fetchCutoff } from "@/features/cutoff/query/cutoff";
import { DEFAULT_CUTOFF, periodOf } from "@/features/cutoff/query/cutoff-math";
import { baseAmount } from "@/features/currency/money";

export type { CreateTransactionParams, UpdateTransactionParams };

// ============================================================================
// Pure Calculation Helpers
// ============================================================================

/**
 * Calculates the signed contribution of a transaction towards a goal.
 * Spending from a wallet into a goal is saving: the wallet goes down and the goal goes up.
 * EXPENSE: +amount
 * INCOME, TRANSFER or unattributed: 0 (only an expense can be linked to a goal)
 */
export function calculateGoalContribution(
  type: TransactionType,
  amount: number,
  goalId?: string | null
): number {
  if (!goalId || goalId.trim() === "" || goalId === "none") return 0;
  const numAmount = Number(amount);
  if (isNaN(numAmount) || numAmount <= 0) return 0;
  return type === "EXPENSE" ? numAmount : 0;
}

/**
 * Calculates the net difference delta to apply when modifying a transaction
 * attributed to the same goal.
 * Delta = C(new) - C(old)
 */
export function calculateSameGoalDelta(
  oldType: TransactionType,
  oldAmount: number,
  newType: TransactionType,
  newAmount: number,
  goalId: string
): number {
  const oldC = calculateGoalContribution(oldType, oldAmount, goalId);
  const newC = calculateGoalContribution(newType, newAmount, goalId);
  return newC - oldC;
}

/**
 * Calculates all goal adjustments required when updating a transaction.
 * Returns a map of goalId -> delta amount to apply.
 */
export function calculateGoalAttributionDeltas(params: {
  oldGoalId?: string | null;
  oldType: TransactionType;
  oldAmount: number;
  newGoalId?: string | null;
  newType: TransactionType;
  newAmount: number;
}): Record<string, number> {
  const { oldGoalId, oldType, oldAmount, newGoalId, newType, newAmount } = params;
  const gOld = oldGoalId && oldGoalId.trim() !== "" && oldGoalId !== "none" ? oldGoalId : null;
  const gNew = newGoalId && newGoalId.trim() !== "" && newGoalId !== "none" ? newGoalId : null;

  const deltas: Record<string, number> = {};
  const oldContrib = calculateGoalContribution(oldType, oldAmount, gOld);
  const newContrib = calculateGoalContribution(newType, newAmount, gNew);

  if (gOld === gNew) {
    if (gOld) {
      const netDelta = newContrib - oldContrib;
      if (netDelta !== 0) {
        deltas[gOld] = netDelta;
      }
    }
  } else {
    if (gOld && oldContrib !== 0) {
      deltas[gOld] = -oldContrib; // Reversal of old goal
    }
    if (gNew && newContrib !== 0) {
      deltas[gNew] = newContrib;  // Application to new goal
    }
  }

  return deltas;
}

// ============================================================================
// Adjustment helpers (compare-and-swap, errors surface)
// ============================================================================
async function adjustGoalAmount(goalId: string, delta: number, opts: { allowMissing?: boolean } = {}): Promise<void> {
  if (delta === 0) return;
  try {
    await adjustNumeric("goals", goalId, "current_amount", delta);
  } catch (err: any) {
    if (opts.allowMissing) {
      console.warn(`[transactions] adjustGoalAmount goal ${goalId} missing:`, err?.message);
      return;
    }
    throw err;
  }
}

async function adjustWalletBalance(walletId: string, delta: number): Promise<void> {
  if (delta === 0) return;
  await adjustNumeric("wallets", walletId, "balance", delta);
}

export interface WalletMoney {
  type: TransactionType;
  amount: number;
  wallet_id?: string | null;
  to_wallet_id?: string | null;
  admin_fee?: number | null;
  /** Transfer between currencies: what the receiving wallet gets, in its currency (else it gets `amount`). */
  to_amount?: number | null;
}

/**
 * What a transaction does to wallet balances, per wallet id.
 * INCOME credits wallet_id, EXPENSE debits it, TRANSFER debits wallet_id by amount + admin_fee and credits
 * to_wallet_id by amount (same as `transferBetweenWallets`). Create applies it, delete reverses it, and an
 * edit applies `walletDeltaDiff`, so converting a row between types keeps every balance right.
 */
export function walletDeltas(t: WalletMoney): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (id: string | null | undefined, d: number) => {
    if (id && d) out[id] = (out[id] || 0) + d;
  };
  const amount = Number(t.amount) || 0;
  if (t.type === "INCOME") add(t.wallet_id, amount);
  else if (t.type === "EXPENSE") add(t.wallet_id, -amount);
  else {
    add(t.wallet_id, -(amount + (Number(t.admin_fee) || 0)));
    add(t.to_wallet_id, t.to_amount == null ? amount : Number(t.to_amount));
  }
  return out;
}

/** Per-wallet change when `oldT` becomes `newT` (zero entries removed). */
export function walletDeltaDiff(oldT: WalletMoney, newT: WalletMoney): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, d] of Object.entries(walletDeltas(newT))) out[id] = (out[id] || 0) + d;
  for (const [id, d] of Object.entries(walletDeltas(oldT))) out[id] = (out[id] || 0) - d;
  for (const id of Object.keys(out)) if (out[id] === 0) delete out[id];
  return out;
}

async function applyWalletDeltas(deltas: Record<string, number>): Promise<void> {
  for (const [id, d] of Object.entries(deltas)) await adjustWalletBalance(id, d);
}

const negate = (deltas: Record<string, number>) =>
  Object.fromEntries(Object.entries(deltas).map(([id, d]) => [id, -d]));

/** A transfer needs a destination that differs from the source; anything else carries no destination. */
function checkTransfer(t: { type: TransactionType; wallet_id?: string | null; to_wallet_id?: string | null }) {
  if (t.type !== "TRANSFER") return;
  if (!t.wallet_id || !t.to_wallet_id) throw new Error("transactions.errors.transferWalletRequired");
  if (t.wallet_id === t.to_wallet_id) throw new Error("wallets.errors.sameWallet");
}

const TX_SELECT = "*, wallets!transactions_wallet_id_fkey(name), goals!transactions_goal_id_fkey(name)";

function mapTransaction(t: any): Transaction {
  return {
    id: t.id,
    type: t.type as TransactionType,
    amount: Number(t.amount),
    category: t.category,
    description: t.description,
    date: t.date,
    wallet_id: t.wallet_id || "",
    wallet_name: t.wallets?.name || "Dompet",
    to_wallet_id: t.to_wallet_id || null,
    admin_fee: Number(t.admin_fee) || 0,
    receipt_url: t.receipt_url,
    goal_id: t.goal_id || null,
    goal_name: t.goals?.name || null,
    currency: t.currency || undefined,
    base_amount: t.base_amount == null ? undefined : Number(t.base_amount),
    to_amount: t.to_amount == null ? undefined : Number(t.to_amount),
  };
}

/** Saved cut-off; plain calendar months if it cannot be read, so recording a transaction never depends on it. */
const loadCutoff = () => fetchCutoff().catch(() => DEFAULT_CUTOFF);

/**
 * Every budget of the transaction's period (see cut-off settings) that covers this category (via budget_categories)
 * gets `delta` added to its spent amount. Unknown category or no covering budget: nothing happens.
 */
async function adjustBudgetSpent(category: string, date: string, delta: number): Promise<void> {
  if (delta === 0 || !category) return;
  const { data: cat, error: catErr } = await supabase
    .from("categories")
    .select("id")
    .eq("name", category)
    .maybeSingle();
  if (catErr) fail(catErr);
  if (!cat) return;

  const { data: links, error: linkErr } = await supabase
    .from("budget_categories")
    .select("budget_id")
    .eq("category_id", cat.id);
  if (linkErr) fail(linkErr);
  const budgetIds = (links || []).map((l: any) => l.budget_id);
  if (budgetIds.length === 0) return;

  const { data: budgets, error } = await supabase
    .from("budgets")
    .select("id")
    .in("id", budgetIds)
    .eq("period", periodOf(date, await loadCutoff()));
  if (error) fail(error);
  for (const b of budgets || []) {
    await adjustNumeric("budgets", b.id, "spent_amount", delta, { min: 0 });
  }
}

/** Budget spend a transaction represents: only EXPENSE counts, keyed by category + month. */
function budgetImpact(t: { type: TransactionType; amount: number; category: string; date: string }) {
  return t.type === "EXPENSE" && t.category && t.date
    ? { category: t.category, date: t.date, amount: t.amount }
    : null;
}

// ============================================================================
// CRUD Operations
// ============================================================================
export async function fetchTransactions(): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from("transactions")
    .select(TX_SELECT)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) fail(error);
  return (data || []).map(mapTransaction);
}

export async function createTransaction(tx: CreateTransactionParams): Promise<Transaction> {
  const dateStr = tx.date || new Date().toISOString().split("T")[0];
  const normalizedGoalId =
    tx.type === "EXPENSE" && tx.goal_id && tx.goal_id.trim() !== "" && tx.goal_id !== "none" ? tx.goal_id : null;
  const toWalletId = tx.type === "TRANSFER" ? tx.to_wallet_id || null : null;
  checkTransfer({ type: tx.type, wallet_id: tx.wallet_id, to_wallet_id: toWalletId });
  const adminFee = tx.type === "TRANSFER" ? Number(tx.admin_fee) || 0 : 0;

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      type: tx.type,
      amount: tx.amount,
      category: tx.category,
      description: tx.description,
      wallet_id: tx.wallet_id,
      date: dateStr,
      receipt_url: tx.receipt_url || null,
      goal_id: normalizedGoalId,
      // only sent when set, so normal transactions never depend on the notes column
      ...(tx.notes ? { notes: tx.notes } : {}),
      ...(toWalletId ? { to_wallet_id: toWalletId, admin_fee: adminFee } : {}),
    })
    .select(TX_SELECT)
    .single();

  if (error) fail(error);
  // The wallet moves by the amount (its own currency); goals and budgets by the base amount the
  // database worked out.
  const base = baseAmount(mapTransaction(data));
  const contribution = calculateGoalContribution(tx.type, base, normalizedGoalId);

  // Apply side effects; if one fails, undo the ones already applied and remove the row.
  const undo: Array<() => Promise<unknown>> = [];
  try {
    for (const [walletId, delta] of Object.entries(
      walletDeltas({ type: tx.type, amount: tx.amount, wallet_id: tx.wallet_id, to_wallet_id: toWalletId, admin_fee: adminFee })
    )) {
      await adjustWalletBalance(walletId, delta);
      undo.push(() => adjustWalletBalance(walletId, -delta));
    }
    if (normalizedGoalId && contribution !== 0) {
      await adjustGoalAmount(normalizedGoalId, contribution);
      undo.push(() => adjustGoalAmount(normalizedGoalId, -contribution));
    }
    if (tx.type === "EXPENSE") {
      await adjustBudgetSpent(tx.category, dateStr, base);
    }
  } catch (err) {
    for (const u of undo.reverse()) await u().catch(() => {});
    await supabase.from("transactions").delete().eq("id", data.id);
    throw err;
  }

  return mapTransaction(data);
}

export async function updateTransaction(params: UpdateTransactionParams): Promise<Transaction> {
  const { data: dbData, error: fetchErr } = await supabase
    .from("transactions")
    .select(TX_SELECT)
    .eq("id", params.id)
    .maybeSingle();
  if (fetchErr) fail(fetchErr);
  if (!dbData) throw new Error(`Transaction with id ${params.id} not found`);
  const existing = mapTransaction(dbData);

  const oldType = existing.type;
  const oldAmount = existing.amount;
  const oldBase = baseAmount(existing);
  const oldGoalId = existing.goal_id || null;
  const oldWalletId = existing.wallet_id;
  const oldToWalletId = existing.to_wallet_id || null;
  const oldFee = existing.admin_fee || 0;

  const newType = params.type !== undefined ? params.type : oldType;
  const newAmount = params.amount !== undefined ? Number(params.amount) : oldAmount;
  const newWalletId = params.wallet_id !== undefined ? params.wallet_id : oldWalletId;
  const requestedGoalId =
    params.goal_id !== undefined
      ? (params.goal_id && params.goal_id.trim() !== "" && params.goal_id !== "none" ? params.goal_id : null)
      : oldGoalId;
  // Only an expense can be linked to a goal.
  const newGoalId = newType === "EXPENSE" ? requestedGoalId : null;
  // Only a transfer has a destination wallet and an admin fee; any other type clears both.
  const newToWalletId =
    newType === "TRANSFER" ? (params.to_wallet_id !== undefined ? params.to_wallet_id : oldToWalletId) : null;
  const newFee = newType === "TRANSFER" ? (params.admin_fee !== undefined ? Number(params.admin_fee) || 0 : oldFee) : 0;
  checkTransfer({ type: newType, wallet_id: newWalletId, to_wallet_id: newToWalletId });

  // 1. Update the row first: if it fails nothing else has been touched.
  const updatePayload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (params.type !== undefined) updatePayload.type = params.type;
  if (params.amount !== undefined) updatePayload.amount = params.amount;
  if (params.category !== undefined) updatePayload.category = params.category;
  if (params.description !== undefined) updatePayload.description = params.description;
  if (params.date !== undefined) updatePayload.date = params.date;
  if (params.wallet_id !== undefined) updatePayload.wallet_id = params.wallet_id;
  if (params.goal_id !== undefined || newGoalId !== oldGoalId) updatePayload.goal_id = newGoalId;
  if (params.receipt_url !== undefined) updatePayload.receipt_url = params.receipt_url;
  if (newToWalletId !== oldToWalletId) updatePayload.to_wallet_id = newToWalletId;
  if (newFee !== oldFee) updatePayload.admin_fee = newFee;
  const { data: updated, error: updateErr } = await supabase
    .from("transactions")
    .update(updatePayload)
    .eq("id", params.id)
    .select(TX_SELECT)
    .single();
  if (updateErr) fail(updateErr);
  const newBase = baseAmount(mapTransaction(updated));

  // 2. Goal attribution deltas, in the base currency
  const goalDeltas = calculateGoalAttributionDeltas({
    oldGoalId,
    oldType,
    oldAmount: oldBase,
    newGoalId,
    newType,
    newAmount: newBase,
  });
  for (const [gId, delta] of Object.entries(goalDeltas)) {
    await adjustGoalAmount(gId, delta, { allowMissing: true });
  }

  // 3. Wallet balances: whatever the new row does minus whatever the old row did
  await applyWalletDeltas(
    walletDeltaDiff(
      { type: oldType, amount: oldAmount, wallet_id: oldWalletId, to_wallet_id: oldToWalletId, admin_fee: oldFee },
      { type: newType, amount: newAmount, wallet_id: newWalletId, to_wallet_id: newToWalletId, admin_fee: newFee }
    )
  );

  // 4. Budget spend in the base currency: reverse the old expense, apply the new one (amount, category, month, type may change)
  const oldBudget = budgetImpact({ type: oldType, amount: oldBase, category: existing.category, date: existing.date });
  const newBudget = budgetImpact({
    type: newType,
    amount: newBase,
    category: params.category ?? existing.category,
    date: params.date ?? existing.date,
  });
  const cutoff = oldBudget && newBudget ? await loadCutoff() : DEFAULT_CUTOFF;
  if (
    oldBudget &&
    newBudget &&
    oldBudget.category === newBudget.category &&
    periodOf(oldBudget.date, cutoff) === periodOf(newBudget.date, cutoff)
  ) {
    await adjustBudgetSpent(newBudget.category, newBudget.date, newBudget.amount - oldBudget.amount);
  } else {
    if (oldBudget) await adjustBudgetSpent(oldBudget.category, oldBudget.date, -oldBudget.amount);
    if (newBudget) await adjustBudgetSpent(newBudget.category, newBudget.date, newBudget.amount);
  }

  return mapTransaction(updated);
}

export async function deleteTransaction(id: string): Promise<void> {
  const { data, error } = await supabase.from("transactions").select("*").eq("id", id).maybeSingle();
  if (error) fail(error);
  if (!data) return; // already gone
  const existing = mapTransaction(data);

  // Delete the row first: if it fails nothing else has been touched.
  const { error: delErr } = await supabase.from("transactions").delete().eq("id", id);
  if (delErr) fail(delErr);

  // Reverse goal attribution, wallet balance and budget spend.
  if (existing.goal_id) {
    const oldContribution = calculateGoalContribution(existing.type, baseAmount(existing), existing.goal_id);
    await adjustGoalAmount(existing.goal_id, -oldContribution, { allowMissing: true });
  }
  await applyWalletDeltas(negate(walletDeltas(existing)));
  const oldBudget = budgetImpact({ ...existing, amount: baseAmount(existing) });
  if (oldBudget) await adjustBudgetSpent(oldBudget.category, oldBudget.date, -oldBudget.amount);
}
