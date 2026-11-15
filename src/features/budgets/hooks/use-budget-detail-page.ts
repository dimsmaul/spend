import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useTransactions } from "@/features/transactions";
import { useCategories } from "@/features/categories";
import { useCutoff, useCurrentPeriod, DEFAULT_CUTOFF, periodOf } from "@/features/cutoff";
import { useBudget, useBudgets } from "../query/queries";

export function useBudgetDetailPage() {
  const { id: paramId } = useParams<{ id: string }>();
  const location = useLocation();
  const id = paramId || location.pathname.split("/").filter(Boolean).pop();
  const navigate = useNavigate();

  const currentPeriod = useCurrentPeriod();
  const { data: budgets = [] } = useBudgets(currentPeriod);
  const { data: directBudget, isLoading: isBudgetLoading, isError: budgetError } = useBudget(id);
  const { data: transactions = [] } = useTransactions();
  const { data: categories = [] } = useCategories();
  const { data: cutoff } = useCutoff();

  // Find budget either from direct query or parent list
  const budget = directBudget || budgets.find((b) => b.id === id) || null;

  // The expenses that count for this budget: its categories, within its period (cut-off aware)
  const coveredNames = budget
    ? categories.filter((c) => budget.category_ids?.includes(c.id)).map((c) => c.name)
    : [];
  const matchingTransactions = budget
    ? transactions.filter(
        (tx) =>
          tx.type === "EXPENSE" &&
          coveredNames.includes(tx.category) &&
          periodOf(tx.date, cutoff ?? DEFAULT_CUTOFF) === budget.period
      )
    : [];

  const pct = budget && budget.target_amount > 0 ? Math.round((budget.spent_amount / budget.target_amount) * 100) : 0;
  const isOver = !!budget && budget.spent_amount > budget.target_amount;
  const remaining = budget ? budget.target_amount - budget.spent_amount : 0;

  return {
    budget,
    budgetError,
    isBudgetLoading,
    currentPeriod,
    matchingTransactions,
    pct,
    isOver,
    remaining,
    goBack: () => navigate("/budget"),
  };
}
