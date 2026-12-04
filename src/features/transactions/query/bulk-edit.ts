// Bulk edit, applying half: carries out a plan from `planBulkEdit` through updateTransaction /
// deleteTransaction, so wallet balances, goals and budgets move exactly as for a single edit.
import type { UpdateTransactionParams } from "../types";
import type { BulkChange, BulkPlan } from "../domain/bulk-plan";
import { deleteTransaction, updateTransaction } from "./transactions";

export interface BulkResult {
  /** Ids saved and still saved: every change on success; on a failed update, [] (all undone); on a failed delete, the ones deleted before it. */
  applied: string[];
  /** The row that failed, with the error message (often an i18n key such as transactions.errors.walletCurrencyChange). */
  error?: { id: string; message: string };
  /** Updates that could not be undone after the failure: still edited. */
  rollbackFailed: string[];
}

/** The update that puts a changed row back the way the plan saw it. */
function undoParams(change: BulkChange): UpdateTransactionParams {
  const { before, params } = change;
  const undo: UpdateTransactionParams = { id: change.id };
  for (const key of ["category", "description", "date", "type", "wallet_id", "goal_id"] as const) {
    if (params && key in params) (undo as any)[key] = before[key] ?? null;
  }
  return undo;
}

const message = (err: unknown) => (err instanceof Error && err.message ? err.message : "common.somethingWrong");

/**
 * Applies the plan's changes one at a time (they adjust the same wallet balances).
 * Updates are all-or-nothing: if one fails, the ones already saved are put back with an update to their
 * old values (a failure there is reported in `rollbackFailed`). The failing row itself is not undone:
 * updateTransaction writes the row before balances, so if it failed half-way its balances may need a check.
 * Deletes stop at the first failure and report what was deleted: a deleted row cannot be put back as it
 * was (createTransaction gives a new id, drops notes, and cannot recreate a transfer between currencies).
 */
export async function applyBulkEdit(
  plan: BulkPlan,
  onProgress?: (done: number, total: number) => void,
): Promise<BulkResult> {
  const done: BulkChange[] = [];
  const total = plan.changes.length;
  for (const change of plan.changes) {
    try {
      if (change.params) await updateTransaction(change.params);
      else await deleteTransaction(change.id);
    } catch (err) {
      const error = { id: change.id, message: message(err) };
      if (plan.patch.kind === "delete") return { applied: done.map((c) => c.id), error, rollbackFailed: [] };
      const rollbackFailed: string[] = [];
      for (const prev of done.reverse()) {
        await updateTransaction(undoParams(prev)).catch(() => rollbackFailed.push(prev.id));
      }
      return { applied: [], error, rollbackFailed };
    }
    done.push(change);
    onProgress?.(done.length, total);
  }
  return { applied: done.map((c) => c.id), rollbackFailed: [] };
}
