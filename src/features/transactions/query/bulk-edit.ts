// Bulk edit, applying half: sends a plan from `planBulkEdit` to the database in one call
// (bulk_edit_transactions, supabase/bulk-edit.sql). The database does per row what
// updateTransaction / deleteTransaction do (wallet balances, goals) in one transaction, so a
// failure anywhere keeps nothing, and a closed tab cannot leave half a batch.
import { supabase } from "@/lib/supabase";
import type { BulkPlan } from "../domain/bulk-plan";

export interface BulkResult {
  /** Ids changed: every change on success, [] on failure (the database kept nothing). */
  applied: string[];
  /** The row that failed (when the database says), with the cause: often an i18n key such as transactions.errors.walletCurrencyChange. */
  error?: { id: string; message: string };
  /** Always []: kept for callers written against the per-row version. */
  rollbackFailed: string[];
}

/** The change list the database function takes. */
export const toRpcChanges = (plan: BulkPlan) =>
  plan.changes.map((c) => {
    if (!c.params) return { id: c.id, op: "delete" as const };
    const { id: _id, ...set } = c.params;
    return { id: c.id, op: "update" as const, set };
  });

/** PostgREST answers PGRST202 when the function is not in the database yet. */
const isMissingFunction = (error: { code?: string; message?: string }) =>
  error.code === "PGRST202" || /could not find the function/i.test(error.message ?? "");

/** Applies the whole plan in one database call. Never throws; `onProgress` is called once, at the end. */
export async function applyBulkEdit(
  plan: BulkPlan,
  onProgress?: (done: number, total: number) => void,
): Promise<BulkResult> {
  const total = plan.changes.length;
  if (total === 0) return { applied: [], rollbackFailed: [] };
  try {
    const { error } = await supabase.rpc("bulk_edit_transactions", { p_changes: toRpcChanges(plan) });
    if (error) {
      const message = isMissingFunction(error) ? "transactions.bulk.errors.notDeployed" : error.message || "common.somethingWrong";
      return { applied: [], error: { id: (error as { details?: string }).details ?? "", message }, rollbackFailed: [] };
    }
  } catch (err) {
    const message = err instanceof Error && err.message ? err.message : "common.somethingWrong";
    return { applied: [], error: { id: "", message }, rollbackFailed: [] };
  }
  onProgress?.(total, total);
  return { applied: plan.changes.map((c) => c.id), rollbackFailed: [] };
}
