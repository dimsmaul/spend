import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import type { Wallet } from "@/types";
import { useCreateDebt } from "../query/queries";
import { makeCreateDebtSchema, type CreateDebtValues } from "../validation/debt-schemas";
import { errorText } from "./debt-utils";

const emptyValues = (walletId: string): CreateDebtValues => ({
  type: "RECEIVABLE",
  person_name: "",
  amount: "",
  wallet_id: walletId,
  due_date: "",
  notes: "",
});

export function useCreateDebtForm(wallets: Wallet[]) {
  const { t } = useI18n();
  const createDebtMutation = useCreateDebt();
  const run = useSingleFlight();
  const schema = useMemo(() => makeCreateDebtSchema(t), [t]);

  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CreateDebtValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(""),
  });

  const open = () => {
    setError(null);
    form.reset(emptyValues(wallets[0]?.id || ""));
    setOpen(true);
  };

  const onSubmit = (values: CreateDebtValues) =>
    run(async () => {
      setError(null);
      try {
        await createDebtMutation.mutateAsync({
          type: values.type,
          person_name: values.person_name,
          amount: Number(values.amount),
          due_date: values.due_date || new Date().toISOString().split("T")[0],
          notes: values.notes.trim() || undefined,
          wallet_id: values.wallet_id,
        });
      } catch (err) {
        setError(errorText(t, err));
        return;
      }
      form.reset(emptyValues(wallets[0]?.id || ""));
      setOpen(false);
    });

  return {
    form,
    onSubmit,
    isOpen,
    setOpen,
    open,
    error,
    isPending: createDebtMutation.isPending || form.formState.isSubmitting,
  };
}
