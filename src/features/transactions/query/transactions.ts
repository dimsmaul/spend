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

function walletImpact(type: TransactionType, amount: number): number {
  return type === "INCOME" ? amount : type === "EXPENSE" ? -amount : 0;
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
    receipt_url: t.receipt_url,
    goal_id: t.goal_id || null,
    goal_name: t.goals?.name || null,
    currency: t.currency || undefined,
    base_amount: t.base_amount == null ? undefined : Number(t.base_amount),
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
    const walletDelta = walletImpact(tx.type, tx.amount);
    if (tx.wallet_id && walletDelta !== 0) {
      await adjustWalletBalance(tx.wallet_id, walletDelta);
      undo.push(() => adjustWalletBalance(tx.wallet_id, -walletDelta));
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

  const newType = params.type !== undefined ? params.type : oldType;
  const newAmount = params.amount !== undefined ? Number(params.amount) : oldAmount;
  const newWalletId = params.wallet_id !== undefined ? params.wallet_id : oldWalletId;
  const requestedGoalId =
    params.goal_id !== undefined
      ? (params.goal_id && params.goal_id.trim() !== "" && params.goal_id !== "none" ? params.goal_id : null)
      : oldGoalId;
  // Only an expense can be linked to a goal.
  const newGoalId = newType === "EXPENSE" ? requestedGoalId : null;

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

  // 3. Wallet balance deltas
  const oldWalletImpact = walletImpact(oldType, oldAmount);
  const newWalletImpact = walletImpact(newType, newAmount);

  if (oldWalletId === newWalletId) {
    const netWalletDelta = newWalletImpact - oldWalletImpact;
    if (netWalletDelta !== 0 && oldWalletId) {
      await adjustWalletBalance(oldWalletId, netWalletDelta);
    }
  } else {
    if (oldWalletId && oldWalletImpact !== 0) {
      await adjustWalletBalance(oldWalletId, -oldWalletImpact);
    }
    if (newWalletId && newWalletImpact !== 0) {
      await adjustWalletBalance(newWalletId, newWalletImpact);
    }
  }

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
  if (existing.wallet_id) {
    await adjustWalletBalance(existing.wallet_id, -walletImpact(existing.type, existing.amount));
  }
  const oldBudget = budgetImpact({ ...existing, amount: baseAmount(existing) });
  if (oldBudget) await adjustBudgetSpent(oldBudget.category, oldBudget.date, -oldBudget.amount);
}
