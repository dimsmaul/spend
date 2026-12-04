import { useBudgets } from "@/features/budgets";
import { DEFAULT_CUTOFF, periodOf, todayLocal } from "@/features/cutoff/query/cutoff-math";
import { useCutoff, useCurrentPeriod } from "@/features/cutoff/query/queries";
import type { Transaction } from "@/types";
import { useI18n } from "@/i18n";
import { categoryTrend, expensesBy, foldSlices, lastPeriods, monthlyFlow, spendingPace } from "./report-series";

/** The report charts, drawn from the (filtered) transactions given. */
export function useReportCharts(transactions: Transaction[], categories: string[] = []) {
  const { t } = useI18n();
  const { data: cutoffData } = useCutoff();
  const cutoff = cutoffData ?? DEFAULT_CUTOFF;
  const current = useCurrentPeriod();
  const { data: budgets = [] } = useBudgets(current);

  const periods = lastPeriods(current, 6);
  const thisMonth = transactions.filter((tx) => periodOf(tx.date.slice(0, 10), cutoff) === current);
  const other = t("reports.other");

  return {
    flow: monthlyFlow(transactions, periods, cutoff),
    share: foldSlices(expensesBy(thisMonth, (tx) => tx.category), 5, other),
    trend: categoryTrend(transactions, periods, cutoff, 4),
    pace: spendingPace(transactions, current, cutoff, todayLocal()),
    wallets: foldSlices(expensesBy(thisMonth, (tx) => tx.wallet_name || "-"), 8, other),
    budgetUsage: (categories.length ? budgets.filter((b) => categories.includes(b.category)) : budgets).map((b) => ({ name: b.category, limit: b.target_amount, spent: b.spent_amount })),
  };
}
