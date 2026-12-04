import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useGoals } from "@/features/goals";
import { useInBase } from "@/features/currency";
import { useI18n } from "@/i18n/useI18n";
import { useWallets, useDeleteWallet } from "../query/queries";
import { getConnectedGoalsForWallet } from "../query/wallets";
import { errorText } from "./wallet-utils";
import { useConfirm } from "@/components/confirm-provider";
import { usePagination } from "@/hooks/use-pagination";

export function useWalletsPage() {
  const { t } = useI18n();
  const { data: wallets = [], error: walletsError, isLoading } = useWallets();
  const { data: goals = [] } = useGoals();
  const deleteWalletMutation = useDeleteWallet();

  const [pageError, setPageError] = useState<string | null>(null);
  const run = useSingleFlight();
  const confirm = useConfirm();

  const inBase = useInBase();
  const totalBalance = wallets.reduce((sum, w) => sum + inBase.balance(w), 0);
  const bankCount = wallets.filter((w) => w.type === "BANK").length;
  const ewalletCount = wallets.filter((w) => w.type === "E_WALLET").length;

  const cards = wallets.map((w) => ({ wallet: w, connectedGoals: getConnectedGoalsForWallet(w.id, goals, wallets) }));

  const pagination = usePagination(cards);

  const remove = (id: string) =>
    run(async () => {
      if (!(await confirm(t("wallets.deleteConfirm")))) return;
      setPageError(null);
      try {
        await deleteWalletMutation.mutateAsync(id);
      } catch (err) {
        setPageError(errorText(t, err));
      }
    }, id);

  const deletingId = deleteWalletMutation.isPending ? deleteWalletMutation.variables : null;

  return { wallets, goals, cards, pagination, isLoading, walletsError, pageError, totalBalance, bankCount, ewalletCount, remove, deletingId };
}
