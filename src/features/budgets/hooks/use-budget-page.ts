import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useBudgets, useDeleteBudget } from "../query/queries";
import { errorText } from "./budget-utils";
import { useConfirm } from "@/components/confirm-provider";
import { addMonths, useCurrentPeriod } from "@/features/cutoff";
import { usePagination } from "@/hooks/use-pagination";
import { matchesQuery, useUrlFilters } from "@/hooks/use-url-filters";

export function useBudgetPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const currentPeriod = useCurrentPeriod();
  const filters = useUrlFilters({ period: "", q: "", status: "ALL" });
  // The picker offers this budget period and the 11 before it; empty = this one.
  const periods = Array.from({ length: 12 }, (_, i) => addMonths(currentPeriod, -i));
  const period = filters.values.period || currentPeriod;
  const { data: budgetsData = [], isError: loadError, isLoading } = useBudgets(period);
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

  const { q, status } = filters.values;
  const shown = budgets.filter((b) => {
    const pct = b.target > 0 ? (b.spent / b.target) * 100 : 0;
    const state = pct > 100 ? "over" : pct >= 80 ? "near" : "ok";
    return matchesQuery(q, b.category) && (status === "ALL" || status === state);
  });

  const pagination = usePagination(shown, undefined, filters.key);

  return {
    currentPeriod,
    period,
    periods,
    filters,
    budgets: shown,
    hasBudgets: budgets.length > 0,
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
