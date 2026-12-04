import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useWallets } from "@/features/wallets";
import { useTransactions } from "@/features/transactions";
import { useBudgets } from "@/features/budgets";
import { useCategories } from "@/features/categories";
import { useDebts } from "@/features/debts";
import { useCutoff, useCurrentPeriod, DEFAULT_CUTOFF, todayLocal } from "@/features/cutoff";
import { baseAmount, useInBase } from "@/features/currency";
import {
  activeFilterCount,
  filterTransactions,
  readFilters,
  resolveRange,
  writeFilters,
  type DashboardFilters,
} from "./dashboard-filters";

export function useDashboardPage() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const setFilters = (patch: Partial<DashboardFilters>) =>
    setParams(writeFilters({ ...filters, ...patch }), { replace: true });
  const clearFilters = () => setParams(new URLSearchParams(), { replace: true });

  const { data: cutoff } = useCutoff();
  const range = resolveRange(filters, cutoff ?? DEFAULT_CUTOFF, todayLocal());
  const currentPeriod = useCurrentPeriod();

  const { data: wallets = [], isError: walletsError } = useWallets();
  const { data: debts = [], isError: debtsError } = useDebts();
  // The budget card shows the budget period picked in the filter, else the current one.
  const { data: budgets = [], isError: budgetsError } = useBudgets(range.period);
  const { data: categories = [] } = useCategories();
  const { data: transactions = [], isError: transactionsError } = useTransactions();
  const loadError = walletsError || debtsError || budgetsError || transactionsError;

  const filtered = filterTransactions(transactions, filters, range);
  const inBase = useInBase();
  const income = filtered.filter((t) => t.type === "INCOME").reduce((sum, t) => sum + baseAmount(t), 0);
  const expense = filtered.filter((t) => t.type === "EXPENSE").reduce((sum, t) => sum + baseAmount(t), 0);

  // Balances are today's values, at today's rate: the wallet filter narrows them, the dates can't.
  const shownWallets = filters.wallets.length ? wallets.filter((w) => filters.wallets.includes(w.id)) : wallets;
  const totalCash = shownWallets.reduce((sum, w) => sum + inBase.balance(w), 0);
  const totalPayableDebts = debts
    .filter((d) => d.type === "PAYABLE" && d.status !== "PAID")
    .reduce((sum, d) => sum + d.remaining_amount, 0);
  // The investment portfolio is hidden for now (the Investments menu is off), so it is not part of net worth either.
  const netWorth = totalCash - totalPayableDebts;

  // Budgets covering a picked category (by their own category or any category they cover).
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const shownBudgets = filters.categories.length
    ? budgets.filter((b) =>
        [b.category, ...(b.category_ids ?? []).map((id) => categoryName.get(id))].some(
          (name) => name && filters.categories.includes(name),
        ),
      )
    : budgets;
  const targetBudget = shownBudgets.reduce((acc, b) => acc + b.target_amount, 0);
  const spentBudget = shownBudgets.reduce((acc, b) => acc + b.spent_amount, 0);
  const budgetPercentage = targetBudget > 0 ? Math.round((spentBudget / targetBudget) * 100) : 0;

  // Filter choices: every category used in a transaction or set up in Categories.
  const categoryOptions = [...new Set([...transactions.map((t) => t.category), ...categories.map((c) => c.name)])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  return {
    loadError,
    filters,
    setFilters,
    clearFilters,
    activeFilters: activeFilterCount(filters),
    range,
    wallets,
    categoryOptions,
    walletFiltered: filters.wallets.length > 0,
    shownWalletCount: shownWallets.length,
    totalCash,
    netWorth,
    income,
    expense,
    targetBudget,
    spentBudget,
    budgetPercentage,
    budgetPeriod: range.period ?? currentPeriod,
    filtered,
    recentTransactions: filtered.slice(0, 5),
    hasTransactions: transactions.length > 0,
  };
}
