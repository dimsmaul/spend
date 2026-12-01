import { useWallets } from "@/features/wallets";
import { useTransactions } from "@/features/transactions";
import { useBudgets } from "@/features/budgets";
import { useDebts } from "@/features/debts";
import { useCutoff, useCurrentPeriod, DEFAULT_CUTOFF, periodOf } from "@/features/cutoff";

export function useDashboardPage() {
  const { data: wallets = [], isError: walletsError } = useWallets();
  const { data: debts = [], isError: debtsError } = useDebts();
  const { data: budgets = [], isError: budgetsError } = useBudgets();
  const { data: transactions = [], isError: transactionsError } = useTransactions();
  const { data: cutoff } = useCutoff();
  const currentPeriod = useCurrentPeriod();
  const loadError = walletsError || debtsError || budgetsError || transactionsError;

  const totalCash = wallets.reduce((sum, w) => sum + w.balance, 0);
  const totalPayableDebts = debts
    .filter((d) => d.type === "PAYABLE" && d.status !== "PAID")
    .reduce((sum, d) => sum + d.remaining_amount, 0);

  // The investment portfolio is hidden for now (the Investments menu is off), so it is not part of net worth either.
  const netWorth = totalCash - totalPayableDebts;

  // Cash flow of the current budget month (cut-off aware)
  const thisMonth = transactions.filter((t) => periodOf(t.date, cutoff ?? DEFAULT_CUTOFF) === currentPeriod);
  const monthIncome = thisMonth.filter((t) => t.type === "INCOME").reduce((sum, t) => sum + t.amount, 0);
  const monthExpense = thisMonth.filter((t) => t.type === "EXPENSE").reduce((sum, t) => sum + t.amount, 0);

  const targetBudget = budgets.reduce((acc, b) => acc + b.target_amount, 0);
  const spentBudget = budgets.reduce((acc, b) => acc + b.spent_amount, 0);
  const budgetPercentage = targetBudget > 0 ? Math.round((spentBudget / targetBudget) * 100) : 0;

  const recentTransactions = transactions.slice(0, 5);

  return {
    loadError,
    totalCash,
    monthIncome,
    monthExpense,
    netWorth,
    targetBudget,
    spentBudget,
    budgetPercentage,
    transactions,
    recentTransactions,
  };
}
