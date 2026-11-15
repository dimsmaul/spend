import { useEffect } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { getConnectedGoalsForWallet } from "@/features/wallets";
import type { Goal, Wallet } from "@/types";
import { isGoalAvailable } from "./transactions-utils";

interface WalletGoalFields {
  wallet_id: string;
  goal_id: string;
}

interface Options {
  /** create/scan forms fall back to the first wallet while wallet_id is still empty */
  fallbackToFirstWallet?: boolean;
  /** edit form only enforces the invariant while its dialog is open */
  active?: boolean;
}

/** Wallet <-> goal invariant: the chosen goal must stay linked to the chosen wallet. */
export function useTransactionGoalLink(
  rawForm: UseFormReturn<any>,
  wallets: Wallet[],
  goals: Goal[],
  { fallbackToFirstWallet = true, active = true }: Options = {}
) {
  const form = rawForm as UseFormReturn<WalletGoalFields>;
  const rawWalletId = useWatch({ control: form.control, name: "wallet_id" });
  const goalId = useWatch({ control: form.control, name: "goal_id" });

  const walletId = fallbackToFirstWallet ? rawWalletId || wallets[0]?.id || "" : rawWalletId;
  const availableGoals = getConnectedGoalsForWallet(walletId, goals, wallets);

  const onWalletChange = (newWalletId: string) => {
    form.setValue("wallet_id", newWalletId);
    const available = getConnectedGoalsForWallet(newWalletId, goals, wallets);
    if (goalId && !isGoalAvailable(available, goalId)) {
      form.setValue("goal_id", "");
    }
  };

  useEffect(() => {
    if (!active || !walletId) return;
    const available = getConnectedGoalsForWallet(walletId, goals, wallets);
    if (goalId && !isGoalAvailable(available, goalId)) {
      form.setValue("goal_id", "");
    }
  }, [active, walletId, goals, wallets, goalId, form]);

  return { walletId, goalId, availableGoals, onWalletChange };
}
