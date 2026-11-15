import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useWallets, useUpdateWalletGoals } from "@/features/wallets";
import { useI18n } from "@/i18n/useI18n";
import { useCreateGoal } from "../query/queries";
import { makeCreateGoalSchema, type CreateGoalValues } from "../validation/goal-schemas";
import { errorText } from "./goal-utils";

const emptyValues = (walletIds: string[]): CreateGoalValues => ({
  emoji: "🎯",
  name: "",
  target_amount: "",
  initial_saved: "",
  deadline: "",
  wallet_ids: walletIds,
});

export function useCreateGoalForm() {
  const { t } = useI18n();
  const { data: wallets = [] } = useWallets();
  const createGoalMutation = useCreateGoal();
  const updateWalletGoalsMutation = useUpdateWalletGoals();
  const schema = useMemo(() => makeCreateGoalSchema(t), [t]);
  const run = useSingleFlight();

  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CreateGoalValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues([]),
  });

  const open = () => {
    setError(null);
    form.reset(emptyValues(wallets[0]?.id ? [wallets[0].id] : []));
    setOpen(true);
  };

  const onSubmit = async (values: CreateGoalValues) => {
    setError(null);

    // Wallets may have finished loading after the dialog opened: default to the first one.
    const linkWalletIds = values.wallet_ids.length > 0 ? values.wallet_ids : wallets[0] ? [wallets[0].id] : [];

    try {
      const created = await createGoalMutation.mutateAsync({
        name: values.name.trim(),
        target_amount: Number(values.target_amount),
        current_amount: Number(values.initial_saved) || 0,
        deadline: values.deadline || undefined,
        wallet_id: linkWalletIds[0],
        icon: values.emoji.trim() || undefined,
      });

      // wallet.goal_ids is the multi-wallet link; goal.wallet_id (set above) is the primary one.
      for (const wId of linkWalletIds) {
        const w = wallets.find((wal) => wal.id === wId);
        const existing = Array.isArray(w?.goal_ids) ? (w?.goal_ids as string[]) : [];
        if (w && !existing.includes(created.id)) {
          await updateWalletGoalsMutation.mutateAsync({ walletId: wId, goalIds: [...existing, created.id] });
        }
      }
    } catch (err) {
      setError(errorText(t, err));
      return;
    }

    form.reset(emptyValues([]));
    setOpen(false);
  };

  return {
    form,
    onSubmit: (values: CreateGoalValues) => run(() => onSubmit(values)),
    isOpen,
    setOpen,
    open,
    error,
    wallets,
    isPending: createGoalMutation.isPending || form.formState.isSubmitting,
  };
}
