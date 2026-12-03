import { useState } from "react";
import { useWallets } from "@/features/wallets";
import { useI18n } from "@/i18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { usePagination } from "@/hooks/use-pagination";
import { useInbox, useApproveInboxItems, useDiscardInboxItems } from "../query/queries";
import type { InboxItem } from "../types";

export function useInboxPage() {
  const { t } = useI18n();
  const { data: inboxItems = [], isError: loadError, isLoading } = useInbox();
  const [actionError, setActionError] = useState<string | null>(null);
  const flight = useSingleFlight();
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const isBusy = (key: string) => busyKeys.includes(key);
  const run = async (fn: () => Promise<unknown>, key = "") => {
    await flight(async () => {
      setBusyKeys((keys) => [...keys, key]);
      setActionError(null);
      try {
        await fn();
      } catch (err) {
        setActionError(err instanceof Error && err.message ? t(err.message) : t("common.somethingWrong"));
      } finally {
        setBusyKeys((keys) => keys.filter((k) => k !== key));
      }
    }, key);
  };
  const { data: wallets = [] } = useWallets();
  const approveMutation = useApproveInboxItems();
  const discardMutation = useDiscardInboxItems();
  const [selected, setSelected] = useState<string[]>([]);

  const approvalOf = (item: InboxItem) => ({
    item,
    walletId: (wallets.find((w) => w.id === item.wallet_id) || wallets[0])?.id ?? "",
    category: item.category || "Lainnya",
    type: item.type,
  });
  /** Ids still pending, in inbox order: a selection never outlives the drafts it points at. */
  const pendingOf = (ids: string[]) => inboxItems.filter((i) => ids.includes(i.id));

  const handleApprove = async (id: string) => {
    const items = pendingOf([id]);
    if (items.length) await run(() => approveMutation.mutateAsync(items.map(approvalOf)), id);
  };

  const handleApproveAll = async () => {
    await run(() => approveMutation.mutateAsync(inboxItems.map(approvalOf)), "all");
  };

  const handleDiscard = async (id: string) => {
    await run(() => discardMutation.mutateAsync([id]), id);
  };

  const selectedItems = pendingOf(selected);
  const toggleSelected = (ids: string[], on: boolean) =>
    setSelected((prev) => (on ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id))));
  const clearSelection = () => setSelected([]);

  const handleApproveSelected = async () => {
    await run(() => approveMutation.mutateAsync(selectedItems.map(approvalOf)).finally(clearSelection), "selected");
  };

  const handleDiscardSelected = async () => {
    await run(() => discardMutation.mutateAsync(selectedItems.map((i) => i.id)).finally(clearSelection), "selected");
  };

  const pagination = usePagination(inboxItems);

  return {
    inboxItems,
    pagination,
    isLoading,
    wallets,
    loadError,
    actionError,
    isBusy,
    run,
    handleApprove,
    handleApproveAll,
    handleDiscard,
    selectedIds: selectedItems.map((i) => i.id),
    toggleSelected,
    clearSelection,
    handleApproveSelected,
    handleDiscardSelected,
  };
}
