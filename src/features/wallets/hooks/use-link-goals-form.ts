import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Wallet } from "@/types";
import { useUpdateWalletGoals } from "../query/queries";
import { getConnectedGoalsForWallet } from "../query/wallets";
import { linkGoalsSchema, type LinkGoalsValues } from "../validation/wallet-schemas";
import { errorText } from "./wallet-utils";

export function useLinkGoalsForm(wallets: Wallet[], goals: Goal[]) {
  const { t } = useI18n();
  const updateWalletGoalsMutation = useUpdateWalletGoals();
  const run = useSingleFlight();

  const [linking, setLinking] = useState<Wallet | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<LinkGoalsValues>({
    resolver: zodResolver(linkGoalsSchema),
    defaultValues: { goal_ids: [] },
  });

  const open = (wallet: Wallet) => {
    setError(null);
    setLinking(wallet);
    const connected = getConnectedGoalsForWallet(wallet.id, goals, wallets);
    form.reset({ goal_ids: connected.map((g) => g.id) });
  };

  const close = () => setLinking(null);

  const onSubmit = async (values: LinkGoalsValues) => {
    if (!linking) return;
    setError(null);
    try {
      await updateWalletGoalsMutation.mutateAsync({ walletId: linking.id, goalIds: values.goal_ids });
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    setLinking(null);
  };

  return {
    form,
    onSubmit: (values: LinkGoalsValues) => run(() => onSubmit(values)),
    linking,
    goals,
    open,
    close,
    error,
    isPending: updateWalletGoalsMutation.isPending || form.formState.isSubmitting,
  };
}
