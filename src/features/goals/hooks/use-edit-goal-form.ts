import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useWallets, useUpdateWalletGoals, isGoalConnectedToWallet } from "@/features/wallets";
import { useI18n } from "@/i18n/useI18n";
import type { Goal } from "@/types";
import { useUpdateGoal } from "../query/queries";
import { makeEditGoalSchema, type EditGoalValues } from "../validation/goal-schemas";
import { errorText } from "./goal-utils";

const emptyValues: EditGoalValues = { emoji: "🎯", name: "", target_amount: "", deadline: "", wallet_ids: [] };

export function useEditGoalForm() {
  const { t } = useI18n();
  const { data: wallets = [] } = useWallets();
  const updateGoalMutation = useUpdateGoal();
  const updateWalletGoalsMutation = useUpdateWalletGoals();
  const schema = useMemo(() => makeEditGoalSchema(t), [t]);
  const run = useSingleFlight();

  const [editing, setEditing] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<EditGoalValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues,
  });

  const open = (goal: Goal) => {
    setError(null);
    form.reset({
      emoji: goal.icon || "🎯",
      name: goal.name,
      target_amount: String(goal.target_amount),
      deadline: goal.deadline || "",
      wallet_ids: wallets.filter((w) => isGoalConnectedToWallet(goal, w)).map((w) => w.id),
    });
    setEditing(goal);
  };

  const close = () => setEditing(null);

  const onSubmit = async (values: EditGoalValues) => {
    if (!editing) return;
    setError(null);
    try {
      await updateGoalMutation.mutateAsync({
        id: editing.id,
        goal: {
          name: values.name.trim(),
          target_amount: Number(values.target_amount),
          deadline: values.deadline || null,
          icon: values.emoji.trim() || null,
          wallet_id: values.wallet_ids[0] ?? null,
        },
      });

      // wallet.goal_ids is the multi-wallet link: add/remove this goal where the selection changed.
      for (const w of wallets) {
        const existing = Array.isArray(w.goal_ids) ? (w.goal_ids as string[]) : [];
        const has = existing.includes(editing.id);
        const wants = values.wallet_ids.includes(w.id);
        if (has === wants) continue;
        await updateWalletGoalsMutation.mutateAsync({
          walletId: w.id,
          goalIds: wants ? [...existing, editing.id] : existing.filter((id) => id !== editing.id),
        });
      }
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    setEditing(null);
  };

  return {
    form,
    onSubmit: (values: EditGoalValues) => run(() => onSubmit(values)),
    editing,
    open,
    close,
    error,
    wallets,
    isPending: updateGoalMutation.isPending || form.formState.isSubmitting,
  };
}
