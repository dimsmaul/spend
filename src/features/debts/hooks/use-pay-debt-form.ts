import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import type { Wallet } from "@/types";
import { usePayDebt } from "../query/queries";
import { makePayDebtSchema, type PayDebtValues } from "../validation/debt-schemas";
import type { Debt } from "../types";
import { remainingOf, errorText } from "./debt-utils";

export function usePayDebtForm(wallets: Wallet[]) {
  const { t } = useI18n();
  const payDebtMutation = usePayDebt();
  const run = useSingleFlight();

  const [paying, setPaying] = useState<Debt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remaining = paying ? remainingOf(paying) : 0;
  const schema = useMemo(() => makePayDebtSchema(t, remaining), [t, remaining]);

  const form = useForm<PayDebtValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: "", wallet_id: "", note: "" },
  });

  const open = (d: Debt) => {
    setError(null);
    form.reset({ amount: "", wallet_id: d.wallet_id || wallets[0]?.id || "", note: "" });
    setPaying(d);
  };

  const close = () => setPaying(null);

  const onSubmit = (values: PayDebtValues) =>
    run(async () => {
      if (!paying) return;
      setError(null);
      try {
        await payDebtMutation.mutateAsync({
          debtId: paying.id,
          amount: Number(values.amount),
          walletId: values.wallet_id,
          note: values.note.trim() || undefined,
        });
      } catch (err) {
        setError(errorText(t, err));
        return;
      }
      setPaying(null);
    });

  return {
    form,
    onSubmit,
    paying,
    open,
    close,
    error,
    isPending: payDebtMutation.isPending || form.formState.isSubmitting,
  };
}
