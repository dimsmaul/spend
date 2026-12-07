import { useState } from "react";
import { useWallets } from "@/features/wallets";
import { useI18n } from "@/i18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { usePagination } from "@/hooks/use-pagination";
import { matchesQuery, useUrlFilters } from "@/hooks/use-url-filters";
import {
  useInbox,
  useApproveInboxItem,
  useApproveInboxItems,
  useDiscardInboxItem,
  useDiscardInboxItems,
} from "../query/queries";
import type { InboxItem } from "../types";

export function useInboxPage() {
  const { t } = useI18n();
  const { data: allItems = [], isError: loadError, isLoading } = useInbox();
  // Everything below (approve all, selection, paging) works on the drafts the filters show, never hidden ones.
  const filters = useUrlFilters({ q: "", type: "ALL", source: "ALL", wallet: [] as string[] });
  const f = filters.values;
  const inboxItems = allItems.filter(
    (i) =>
      matchesQuery(f.q, i.description, i.category, i.wallet_name) &&
      (f.type === "ALL" || i.type === f.type) &&
      (f.source === "ALL" || i.source === f.source) &&
      (!f.wallet.length || (!!i.wallet_id && f.wallet.includes(i.wallet_id))),
  );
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
  const approveMutation = useApproveInboxItem();
  const approveManyMutation = useApproveInboxItems();
  const discardMutation = useDiscardInboxItem();
  const discardManyMutation = useDiscardInboxItems();
  const [selected, setSelected] = useState<string[]>([]);
  /** The draft open for review; it closes by itself once the draft is handled. */
  const [reviewId, setReviewId] = useState<string | null>(null);
  const reviewItem = allItems.find((i) => i.id === reviewId) ?? null;

  const handleApprove = async (id: string) => {
    const item = inboxItems.find((i) => i.id === id);
    if (!item) return;
    const wallet = wallets.find((w) => w.id === item.wallet_id) || wallets[0];
    await run(() =>
      approveMutation.mutateAsync({
        item,
        walletId: wallet ? wallet.id : "",
        category: item.category || "Lainnya",
        type: item.type,
      }),
      id
    );
  };

  /** Drafts on the server; ones without a known wallet go to the first wallet, as a single approve does. */
  const approveMany = (items: InboxItem[]) =>
    approveManyMutation.mutateAsync({ ids: items.map((i) => i.id), fallbackWalletId: wallets[0]?.id ?? null });

  const handleApproveAll = async () => {
    await run(() => approveMany(inboxItems), "all");
  };

  const handleDiscard = async (id: string) => {
    await run(() => discardMutation.mutateAsync(id), id);
  };

  /** Still-pending drafts among the ticked ids: a selection never outlives the drafts it points at. */
  const selectedItems = inboxItems.filter((i) => selected.includes(i.id));
  const toggleSelected = (ids: string[], on: boolean) =>
    setSelected((prev) => (on ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id))));
  const clearSelection = () => setSelected([]);

  const handleApproveSelected = async () => {
    await run(() => approveMany(selectedItems).finally(clearSelection), "selected");
  };

  const handleDiscardSelected = async () => {
    await run(() => discardManyMutation.mutateAsync(selectedItems.map((i) => i.id)).finally(clearSelection), "selected");
  };

  const pagination = usePagination(inboxItems, undefined, filters.key);

  return {
    inboxItems,
    totalCount: allItems.length,
    filters,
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
    reviewItem,
    setReviewId,
  };
}
