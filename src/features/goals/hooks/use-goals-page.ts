import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useWallets, isGoalConnectedToWallet } from "@/features/wallets";
import { useI18n } from "@/i18n/useI18n";
import type { Goal } from "@/types";
import { useGoals, useDeleteGoal } from "../query/queries";
import { goalProgress, goalRemaining } from "../query/goals";
import { errorText } from "./goal-utils";
import { useConfirm } from "@/components/confirm-provider";
import { usePagination } from "@/hooks/use-pagination";
import { matchesQuery, useUrlFilters } from "@/hooks/use-url-filters";

export function useGoalsPage() {
  const { t } = useI18n();
  const { data: goals = [], error: loadError, isLoading } = useGoals();
  const { data: wallets = [] } = useWallets();
  const deleteGoalMutation = useDeleteGoal();

  const [pageError, setPageError] = useState<string | null>(null);
  const run = useSingleFlight();
  const confirm = useConfirm();

  // A goal is a part of a wallet and may go negative (the wallet "borrows" from it): amounts and
  // totals show the real value; only the progress bar / percentage is clamped to 0-100.
  const totalTarget = goals.reduce((acc, g) => acc + g.target_amount, 0);
  const totalSaved = goals.reduce((acc, g) => acc + g.current_amount, 0);
  const overallPct = goalProgress(totalSaved, totalTarget);

  const cards = goals.map((g) => {
    const remaining = goalRemaining(g.current_amount, g.target_amount);
    return {
      goal: g,
      connectedWallets: wallets.filter((w) => isGoalConnectedToWallet(g, w)),
      pct: goalProgress(g.current_amount, g.target_amount),
      remaining,
      isComplete: g.target_amount > 0 && remaining === 0,
    };
  });

  const filters = useUrlFilters({ q: "", status: "ALL", wallet: [] as string[] });
  const { q, status, wallet } = filters.values;
  const shown = cards.filter(
    (c) =>
      matchesQuery(q, c.goal.name) &&
      (status === "ALL" || (status === "done") === c.isComplete) &&
      (!wallet.length || c.connectedWallets.some((w) => wallet.includes(w.id))),
  );

  const pagination = usePagination(shown, undefined, filters.key);

  const remove = (g: Goal) =>
    run(async () => {
      if (!(await confirm(t("goals.deleteConfirm", { name: g.name })))) return;
      setPageError(null);
      try {
        await deleteGoalMutation.mutateAsync(g.id);
      } catch (err) {
        setPageError(errorText(t, err));
      }
    }, g.id);

  const deletingId = deleteGoalMutation.isPending ? deleteGoalMutation.variables : null;

  return { cards: shown, hasGoals: cards.length > 0, wallets, filters, pagination, isLoading, loadError, pageError, totalTarget, totalSaved, overallPct, remove, deletingId };
}
