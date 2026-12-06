import { useContext, useEffect, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useWallets } from "@/features/wallets";
import { useInBase } from "@/features/currency";
import { useI18n } from "@/i18n/useI18n";
import { useRecurringRules, useToggleRecurring, useDeleteRecurring } from "../query/queries";
import type { RecurringRule } from "../types";
import { runRecurringAndRefresh } from "./use-recurring-runner";
import { monthlyAmount, errorText } from "./recurring-utils";
import { useConfirm } from "@/components/confirm-provider";
import { usePagination } from "@/hooks/use-pagination";
import { matchesQuery, useUrlFilters } from "@/hooks/use-url-filters";

export function useRecurringPage() {
  const { t } = useI18n();
  const { data: rules = [], error: loadError, isLoading } = useRecurringRules();
  const { data: wallets = [], isLoading: walletsLoading } = useWallets();
  const toggleRecurringMutation = useToggleRecurring();
  const deleteRecurringMutation = useDeleteRecurring();
  const queryClient = useContext(QueryClientContext);

  // Run anything that is due whenever this page opens (the app also runs once after login).
  useEffect(() => {
    if (queryClient) void runRecurringAndRefresh(queryClient);
  }, [queryClient]);

  const [pageError, setPageError] = useState<string | null>(null);
  const run = useSingleFlight();
  const confirm = useConfirm();

  const activeRules = rules.filter((r) => !r.is_paused);
  // In the base currency, at today's rate for rules of wallets in another currency.
  const inBase = useInBase();
  const currencyOf = (r: RecurringRule) => wallets.find((w) => w.id === r.wallet_id)?.currency;
  const totalMonthlyCommitment = Math.round(
    activeRules
      .filter((r) => r.type !== "INCOME" && r.type !== "TRANSFER")
      .reduce((sum, r) => sum + monthlyAmount(inBase.balance({ balance: r.amount, currency: currencyOf(r) }), r.interval), 0)
  );

  // Active rules whose wallet is gone/archived cannot run; tell the user which ones.
  const rulesWithoutWallet = walletsLoading
    ? []
    : activeRules.filter(
        (r) =>
          !r.wallet_id ||
          !wallets.some((w) => w.id === r.wallet_id) ||
          (r.type === "TRANSFER" && !wallets.some((w) => w.id === r.to_wallet_id))
      );

  // is_paused flips: an active rule (is_paused=false) becomes paused (true) and vice versa.
  const toggleActive = (rule: RecurringRule) =>
    run(async () => {
      setPageError(null);
      try {
        await toggleRecurringMutation.mutateAsync({ id: rule.id, isPaused: !rule.is_paused });
      } catch (err) {
        setPageError(errorText(t, err));
      }
    }, `toggle:${rule.id}`);

  const remove = (rule: RecurringRule) =>
    run(async () => {
      if (!(await confirm(t("recurring.deleteConfirm", { name: rule.name })))) return;
      setPageError(null);
      try {
        await deleteRecurringMutation.mutateAsync(rule.id);
      } catch (err) {
        setPageError(errorText(t, err));
      }
    }, `delete:${rule.id}`);

  const filters = useUrlFilters({ q: "", type: "ALL", status: "ALL", interval: "ALL", wallet: [] as string[] });
  const f = filters.values;
  const shownRules = rules.filter(
    (r) =>
      matchesQuery(f.q, r.name, r.category, r.wallet_name) &&
      (f.type === "ALL" || r.type === f.type) &&
      (f.status === "ALL" || (f.status === "paused") === r.is_paused) &&
      (f.interval === "ALL" || r.interval === f.interval) &&
      (!f.wallet.length || (!!r.wallet_id && f.wallet.includes(r.wallet_id))),
  );

  const pagination = usePagination(shownRules, undefined, filters.key);

  return {
    rules: shownRules,
    hasRules: rules.length > 0,
    filters,
    pagination,
    isLoading,
    wallets,
    loadError,
    pageError,
    activeCount: activeRules.length,
    totalMonthlyCommitment,
    rulesWithoutWallet,
    toggleActive,
    remove,
    isToggling: toggleRecurringMutation.isPending,
    deletingId: deleteRecurringMutation.isPending ? deleteRecurringMutation.variables : null,
  };
}
