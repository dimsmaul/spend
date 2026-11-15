import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { useCreateRecurring, useUpdateRecurring } from "../query/queries";
import { todayLocal } from "../query/recurring";
import type { RecurringRule } from "../types";
import { makeRecurringSchema, type RecurringFormValues } from "../validation/recurring-schemas";
import { errorText } from "./recurring-utils";

const emptyValues = (walletId: string): RecurringFormValues => ({
  name: "",
  amount: "",
  category: "Tagihan",
  type: "EXPENSE",
  interval: "MONTHLY",
  wallet_id: walletId,
  next_due_date: "",
});

/** One form for create and edit. */
export function useRecurringForm(wallets: Wallet[]) {
  const { t } = useI18n();
  const createRecurringMutation = useCreateRecurring();
  const updateRecurringMutation = useUpdateRecurring();
  const schema = useMemo(() => makeRecurringSchema(t, wallets.length > 0), [t, wallets.length]);
  const run = useSingleFlight();

  const [isOpen, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<RecurringFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(""),
  });

  const openCreate = () => {
    setEditing(null);
    setError(null);
    form.reset(emptyValues(wallets[0]?.id || ""));
    setOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    setEditing(rule);
    setError(null);
    form.reset({
      name: rule.name,
      amount: String(rule.amount),
      category: rule.category,
      type: rule.type === "INCOME" ? "INCOME" : "EXPENSE",
      interval: rule.interval,
      // a rule whose wallet vanished must be given a new one before saving
      wallet_id: rule.wallet_id && wallets.some((w) => w.id === rule.wallet_id) ? rule.wallet_id : "",
      next_due_date: rule.next_due_date,
    });
    setOpen(true);
  };

  const onSubmit = async (values: RecurringFormValues) => {
    setError(null);
    const payload = {
      name: values.name.trim(),
      amount: Number(values.amount),
      type: values.type,
      category: values.category.trim() || "Tagihan",
      wallet_id: values.wallet_id,
      interval: values.interval,
      next_due_date: values.next_due_date || todayLocal(),
    };
    try {
      if (editing) {
        await updateRecurringMutation.mutateAsync({ id: editing.id, rule: payload });
      } else {
        await createRecurringMutation.mutateAsync(payload);
      }
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    setOpen(false);
    setEditing(null);
  };

  return {
    form,
    onSubmit: (values: RecurringFormValues) => run(() => onSubmit(values)),
    isOpen,
    setOpen,
    editing,
    openCreate,
    openEdit,
    error,
    wallets,
    isPending: createRecurringMutation.isPending || updateRecurringMutation.isPending || form.formState.isSubmitting,
  };
}
