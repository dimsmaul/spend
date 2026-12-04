import { supabase } from "@/lib/supabase";
import type { Debt, DebtType, DebtStatus } from "../types";
import { adjustNumeric, fail } from "@/lib/api/atomic";
import { fetchBaseCurrency } from "@/features/currency/query/currency";

const DEBT_SELECT = "*, wallets!debts_wallet_id_fkey(name)";

function mapDebt(d: any): Debt {
  return {
    id: d.id,
    type: d.type as DebtType,
    person_name: d.person_name,
    amount: Number(d.amount),
    remaining_amount: Number(d.remaining_amount),
    due_date: d.due_date,
    status: d.status as DebtStatus,
    wallet_id: d.wallet_id,
    wallet_name: d.wallets?.name || null,
    notes: d.notes,
    created_at: d.created_at,
  };
}

/** Status derived from amounts: nothing paid = UNPAID, all paid = PAID, otherwise PARTIALLY_PAID. */
export function computeDebtStatus(amount: number, remaining: number): DebtStatus {
  if (remaining <= 0) return "PAID";
  if (remaining >= amount) return "UNPAID";
  return "PARTIALLY_PAID";
}

/** Percentage paid, clamped 0-100; 0 when the total amount is 0 (no division by zero). */
export function debtPaidPercent(amount: number, remaining: number): number {
  if (!(amount > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round(((amount - remaining) / amount) * 100)));
}

export async function fetchDebts(): Promise<Debt[]> {
  const { data, error } = await supabase
    .from("debts")
    .select(DEBT_SELECT)
    .order("due_date", { ascending: true });

  if (error) fail(error);
  return (data || []).map(mapDebt);
}

export async function createDebt(debt: {
  type: DebtType;
  person_name: string;
  amount: number;
  due_date: string;
  wallet_id?: string;
  notes?: string;
}): Promise<Debt> {
  if (!(debt.amount > 0)) throw new Error("debts.errors.invalidAmount");

  const { data, error } = await supabase
    .from("debts")
    .insert({
      type: debt.type,
      person_name: debt.person_name,
      amount: debt.amount,
      remaining_amount: debt.amount,
      due_date: debt.due_date,
      status: "UNPAID",
      wallet_id: debt.wallet_id || null,
      notes: debt.notes || null,
    })
    .select(DEBT_SELECT)
    .single();

  if (error) fail(error);
  return mapDebt(data);
}

/** Edit descriptive fields. Payments go through recordDebtPayment so balances stay consistent. */
export async function updateDebt(
  id: string,
  partial: Partial<Pick<Debt, "person_name" | "due_date" | "notes" | "wallet_id">>
): Promise<Debt> {
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (partial.person_name !== undefined) payload.person_name = partial.person_name;
  if (partial.due_date !== undefined) payload.due_date = partial.due_date;
  if (partial.notes !== undefined) payload.notes = partial.notes;
  if (partial.wallet_id !== undefined) payload.wallet_id = partial.wallet_id;

  const { data, error } = await supabase
    .from("debts")
    .update(payload)
    .eq("id", id)
    .select(DEBT_SELECT)
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("debts.errors.notFound");
  return mapDebt(data);
}

/** Debts are in the base currency, so for now only a wallet in it can pay or receive them. */
async function assertBaseWallet(walletId: string): Promise<void> {
  const { data, error } = await supabase.from("wallets").select("currency").eq("id", walletId).maybeSingle();
  if (error) fail(error);
  if (data?.currency && data.currency !== (await fetchBaseCurrency())) throw new Error("debts.errors.foreignWallet");
}

/**
 * Record a (partial or full) payment. PAYABLE: wallet pays out. RECEIVABLE: wallet receives.
 * Uses compare-and-swap on remaining_amount so concurrent payments cannot overwrite each other.
 */
export async function recordDebtPayment(params: {
  debtId: string;
  amount: number;
  walletId?: string;
  note?: string;
}): Promise<void> {
  if (!(params.amount > 0)) throw new Error("debts.errors.invalidAmount");

  let debt: any;
  let applied = false;
  for (let attempt = 0; attempt < 5 && !applied; attempt++) {
    const { data, error } = await supabase.from("debts").select("*").eq("id", params.debtId).maybeSingle();
    if (error) fail(error);
    if (!data) throw new Error("debts.errors.notFound");
    debt = data;

    if (!(params.walletId || debt.wallet_id)) throw new Error("debts.errors.walletRequired");
    if (attempt === 0) await assertBaseWallet(params.walletId || debt.wallet_id);

    const current = Number(debt.remaining_amount);
    if (params.amount > current) throw new Error("debts.errors.exceedsRemaining");
    const newRemaining = current - params.amount;

    const { data: updated, error: updErr } = await supabase
      .from("debts")
      .update({
        remaining_amount: newRemaining,
        status: computeDebtStatus(Number(debt.amount), newRemaining),
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.debtId)
      .eq("remaining_amount", current)
      .select("id");
    if (updErr) fail(updErr);
    applied = Array.isArray(updated) && updated.length > 0;
  }
  if (!applied) throw new Error("wallets.errors.concurrentUpdate");

  const walletId: string = params.walletId || debt.wallet_id;
  const walletDelta = debt.type === "PAYABLE" ? -params.amount : params.amount;
  try {
    await adjustNumeric("wallets", walletId, "balance", walletDelta);
  } catch (err) {
    // ponytail: best-effort rollback of the debt update, not a DB transaction
    await supabase
      .from("debts")
      .update({
        remaining_amount: Number(debt.remaining_amount),
        status: debt.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.debtId);
    throw err;
  }

  const { error: payErr } = await supabase.from("debt_payments").insert({
    debt_id: params.debtId,
    wallet_id: walletId,
    amount: params.amount,
    note: params.note || null,
    date: new Date().toISOString().split("T")[0],
  });
  if (payErr) fail(payErr);
}

export async function deleteDebt(id: string): Promise<void> {
  const { error } = await supabase.from("debts").delete().eq("id", id);
  if (error) fail(error);
}
