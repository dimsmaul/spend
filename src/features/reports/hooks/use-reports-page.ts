import type { Transaction } from "@/types";
import { DEFAULT_CUTOFF, periodOf, useCurrentPeriod, useCutoff } from "@/features/cutoff";
import { baseAmount } from "@/features/currency/money";
import { useI18n } from "@/i18n";

/** Cash flow and category breakdown of the current budget period, from the (filtered) transactions given. */
export function useReportsPage(transactions: Transaction[]) {
  const { t } = useI18n();
  const period = t("reports.thisMonth");
  const { data: cutoff } = useCutoff();
  const current = useCurrentPeriod();
  const thisPeriod = transactions.filter((tx) => periodOf(tx.date.slice(0, 10), cutoff ?? DEFAULT_CUTOFF) === current);

  const income = thisPeriod.filter((t) => t.type === "INCOME").reduce((s, t) => s + baseAmount(t), 0);
  const expense = thisPeriod.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + baseAmount(t), 0);

  const categoryMap = new Map<string, number>();
  thisPeriod
    .filter((t) => t.type === "EXPENSE")
    .forEach((t) => categoryMap.set(t.category, (categoryMap.get(t.category) || 0) + baseAmount(t)));

  const categoryBreakdown = Array.from(categoryMap.entries()).map(([name, amount]) => ({
    name,
    amount,
    pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
  }));

  return { period, categoryBreakdown, cashflow: { income, expense, netSavings: Math.max(0, income - expense) } };
}
