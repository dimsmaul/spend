import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Goal } from "@/types";
import { useDepositGoal } from "../query/queries";
import { makeDepositGoalSchema, type DepositGoalValues } from "../validation/goal-schemas";
import { errorText } from "./goal-utils";

export function useDepositGoalForm() {
  const { t } = useI18n();
  const depositMutation = useDepositGoal();
  const schema = useMemo(() => makeDepositGoalSchema(t), [t]);
  const run = useSingleFlight();

  const [depositing, setDepositing] = useState<Goal | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<DepositGoalValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "" },
  });

  const open = (g: Goal) => {
    setError(null);
    form.reset({ amount: "" });
    setDepositing(g);
  };

  const close = () => setDepositing(null);

  const onSubmit = async (values: DepositGoalValues) => {
    if (!depositing) return;
    setError(null);
    try {
      await depositMutation.mutateAsync({ goalId: depositing.id, amount: Number(values.amount) });
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    setDepositing(null);
  };

  return {
    form,
    onSubmit: (values: DepositGoalValues) => run(() => onSubmit(values)),
    depositing,
    open,
    close,
    error,
    isPending: depositMutation.isPending || form.formState.isSubmitting,
  };
}
