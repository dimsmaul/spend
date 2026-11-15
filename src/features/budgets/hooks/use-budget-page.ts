import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useBudgets, useDeleteBudget } from "../query/queries";
import { errorText } from "./budget-utils";
import { useConfirm } from "@/components/confirm-provider";
import { useCurrentPeriod } from "@/features/cutoff";
import { usePagination } from "@/hooks/use-pagination";

export function useBudgetPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const currentPeriod = useCurrentPeriod();
  const { data: budgetsData = [], isError: loadError, isLoading } = useBudgets(currentPeriod);
  const deleteBudgetMutation = useDeleteBudget();
  const run = useSingleFlight();
  const confirm = useConfirm();
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<string[]>([]);

  const budgets = budgetsData.map((b) => ({
    id: b.id,
    category: b.category,
    target: b.target_amount,
    spent: b.spent_amount,
    period: b.period,
    category_ids: b.category_ids ?? [],
  }));

  const totalTarget = budgets.reduce((acc, curr) => acc + curr.target, 0) || 1;
  const totalSpent = budgets.reduce((acc, curr) => acc + curr.spent, 0);
  const remaining = totalTarget - totalSpent;
  const overallPct = Math.round((totalSpent / totalTarget) * 100);

  const remove = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await run(async () => {
      if (await confirm(t("budget.confirmDelete"))) {
        setActionError(null);
        setDeletingIds((ids) => [...ids, id]);
        try {
          await deleteBudgetMutation.mutateAsync(id);
        } catch (err) {
          setActionError(errorText(t, err));
        } finally {
          setDeletingIds((ids) => ids.filter((x) => x !== id));
        }
      }
    }, id);
  };

  const pagination = usePagination(budgets);

  return {
    currentPeriod,
    budgets,
    pagination,
    isLoading,
    loadError,
    actionError,
    totalTarget,
    totalSpent,
    remaining,
    overallPct,
    remove,
    deletingIds,
    openDetail: (id: string) => navigate(`/budget/${id}`),
  };
}
