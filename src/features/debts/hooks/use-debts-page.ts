import { useState } from "react";
import { useWallets } from "@/features/wallets";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useDebts, usePayDebt, useDeleteDebt } from "../query/queries";
import { useConfirm } from "@/components/confirm-provider";
import { usePagination, DEFAULT_PAGE_SIZE } from "@/hooks/use-pagination";
import { matchesQuery, useUrlFilters } from "@/hooks/use-url-filters";
import type { Debt, DebtTab } from "../types";
import { remainingOf, errorText } from "./debt-utils";

export function useDebtsPage() {
  const { t } = useI18n();
  const { data: debts = [], error: loadError, isLoading } = useDebts();
  const { data: wallets = [] } = useWallets();
  const payDebtMutation = usePayDebt();
  const deleteDebtMutation = useDeleteDebt();
  const run = useSingleFlight();
  const confirm = useConfirm();

  const [activeTab, setActiveTab] = useState<DebtTab>("ALL");
  const [pageError, setPageError] = useState<string | null>(null);

  const totalOwedToMe = debts.filter((d) => d.type === "RECEIVABLE").reduce((acc, d) => acc + remainingOf(d), 0);
  const totalOwedByMe = debts.filter((d) => d.type === "PAYABLE").reduce((acc, d) => acc + remainingOf(d), 0);

  const filters = useUrlFilters({ q: "", wallet: [] as string[] });
  const { q, wallet } = filters.values;

  const filteredDebts = debts.filter((d) => {
    if (!matchesQuery(q, d.person_name, d.notes, d.wallet_name)) return false;
    if (wallet.length && !(d.wallet_id && wallet.includes(d.wallet_id))) return false;
    if (activeTab === "ALL") return true;
    if (activeTab === "PAID") return remainingOf(d) === 0;
    return d.type === activeTab && remainingOf(d) > 0;
  });

  // ids of the rows whose settle/delete request is in flight (disables only those rows' buttons)
  const [busyIds, setBusyIds] = useState<string[]>([]);

  // per-row guard: key = debt id, so other rows stay usable while this one runs
  const runRow = (id: string, action: () => Promise<void>) =>
    run(async () => {
      setBusyIds((ids) => [...ids, id]);
      try {
        await action();
      } finally {
        setBusyIds((ids) => ids.filter((x) => x !== id));
      }
    }, id);

  // "Lunasi": pay everything that is left from the debt's own wallet (or the first wallet)
  const settle = (d: Debt) =>
    runRow(d.id, async () => {
      setPageError(null);
      try {
        await payDebtMutation.mutateAsync({
          debtId: d.id,
          amount: remainingOf(d),
          walletId: d.wallet_id || wallets[0]?.id,
        });
      } catch (err) {
        setPageError(errorText(t, err));
      }
    });

  const remove = (d: Debt) =>
    runRow(d.id, async () => {
      if (!(await confirm(t("debts.deleteConfirm", { name: d.person_name })))) return;
      setPageError(null);
      try {
        await deleteDebtMutation.mutateAsync(d.id);
      } catch (err) {
        setPageError(errorText(t, err));
      }
    });

  const pagination = usePagination(filteredDebts, DEFAULT_PAGE_SIZE, `${activeTab}|${filters.key}`);

  return {
    wallets,
    pagination,
    isLoading,
    loadError,
    pageError,
    activeTab,
    setActiveTab,
    totalOwedToMe,
    totalOwedByMe,
    filteredDebts,
    hasDebts: debts.length > 0,
    filters,
    settle,
    remove,
    busyIds,
  };
}
