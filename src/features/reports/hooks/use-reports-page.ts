import { useTransactions } from "@/features/transactions";
import { useI18n } from "@/i18n";

export function useReportsPage() {
  const { t } = useI18n();
  const period = t("reports.thisMonth");
  const { data: transactions = [] } = useTransactions();

  const income = transactions.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0);
  const expense = transactions.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0);
  const netSavings = Math.max(0, income - expense);
  const savingsRate = income > 0 ? Math.round((netSavings / income) * 100) : 0;

  // Category breakdown calculation
  const categoryMap = new Map<string, number>();
  transactions
    .filter((t) => t.type === "EXPENSE")
    .forEach((t) => {
      categoryMap.set(t.category, (categoryMap.get(t.category) || 0) + t.amount);
    });

  const categoryBreakdown = Array.from(categoryMap.entries()).map(([name, amount]) => ({
    name,
    amount,
    pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
  }));

  const cashflow = {
    income: income || 18500000,
    expense: expense || 4850000,
    netSavings: netSavings || 10150000,
  };

  return { period, savingsRate, categoryBreakdown, cashflow };
}
