import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCategoryRules } from "@/features/categories/query/queries";
import { DEFAULT_CUTOFF, todayLocal, useCutoff } from "@/features/cutoff";
import { useTransactions } from "../query/queries";
import { applyBulkEdit } from "../query/bulk-edit";
import { planBulkEdit, type BulkPatch, type BulkPlan, type BulkSelector } from "../domain/bulk-plan";
import { useTransactionLookups } from "./use-transaction-lookups";

/**
 * Bulk edit with the app's data loaded: `plan` (pure, call it as often as needed) then `apply`.
 * Shared by the Transactions page and the advisor.
 */
export function useBulkEdit() {
  const queryClient = useQueryClient();
  const transactions = useTransactions();
  const { wallets, goals } = useTransactionLookups();
  const rules = useCategoryRules();
  const { data: cutoff } = useCutoff();

  const mutation = useMutation({
    mutationFn: (v: { plan: BulkPlan; onProgress?: (done: number, total: number) => void }) =>
      applyBulkEdit(v.plan, v.onProgress),
    // Also after a failure: some rows may have been saved (or undone).
    onSettled: () => {
      for (const key of ["transactions", "wallets", "budgets", "budget", "goals"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });

  return {
    /** Transactions and rules are loaded: plans are complete. */
    ready: transactions.isSuccess && !rules.isLoading,
    /** Throws an i18n key (transactions.bulk.errors.*) for a selector or patch that cannot be used. */
    plan: (selector: BulkSelector, patch: BulkPatch) =>
      planBulkEdit(
        {
          transactions: transactions.data ?? [],
          wallets,
          goals,
          rules: rules.data ?? [],
          cutoff: cutoff ?? DEFAULT_CUTOFF,
          today: todayLocal(),
        },
        selector,
        patch,
      ),
    /** Never throws: failures come back in the result. Queries are refreshed either way. */
    apply: (plan: BulkPlan, onProgress?: (done: number, total: number) => void) =>
      mutation.mutateAsync({ plan, onProgress }),
    isApplying: mutation.isPending,
  };
}
