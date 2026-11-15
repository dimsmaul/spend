import { useState } from "react";
import { useWallets } from "@/features/wallets";
import { useI18n } from "@/i18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { usePagination } from "@/hooks/use-pagination";
import { useInbox, useApproveInboxItem, useDiscardInboxItem } from "../query/queries";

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
  const approveMutation = useApproveInboxItem();
  const discardMutation = useDiscardInboxItem();

  const handleApprove = async (id: string) => {
    const item = inboxItems.find((i) => i.id === id);
    if (!item) return;
    const wallet = wallets.find((w) => w.id === item.wallet_id) || wallets[0];
    await run(() =>
      approveMutation.mutateAsync({
        item,
        walletId: wallet ? wallet.id : "",
        category: item.category || "Lainnya",
        type: "EXPENSE",
      }),
      id
    );
  };

  const handleApproveAll = async () => {
    await run(async () => {
      for (const item of inboxItems) {
        const wallet = wallets.find((w) => w.id === item.wallet_id) || wallets[0];
        await approveMutation.mutateAsync({
          item,
          walletId: wallet ? wallet.id : "",
          category: item.category || "Lainnya",
          type: "EXPENSE",
        });
      }
    }, "all");
  };

  const handleDiscard = async (id: string) => {
    await run(() => discardMutation.mutateAsync(id), id);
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
  };
}
