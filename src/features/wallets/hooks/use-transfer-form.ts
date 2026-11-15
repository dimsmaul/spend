import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { useTransferWallets } from "../query/queries";
import { makeTransferSchema, type TransferValues } from "../validation/wallet-schemas";
import { errorText } from "./wallet-utils";

export function useTransferForm(wallets: Wallet[]) {
  const { t } = useI18n();
  const transferMutation = useTransferWallets();
  const schema = useMemo(() => makeTransferSchema(t), [t]);
  const run = useSingleFlight();

  const [isOpen, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emptyValues = (): TransferValues => ({
    from: wallets[0]?.id ?? "",
    to: wallets[1]?.id ?? "",
    amount: "",
    fee: "0",
  });

  const form = useForm<TransferValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });

  const open = () => {
    setError(null);
    form.reset(emptyValues());
    setOpen(true);
  };

  const onSubmit = async (values: TransferValues) => {
    setError(null);
    try {
      await transferMutation.mutateAsync({
        fromWalletId: values.from,
        toWalletId: values.to,
        amount: parseInt(values.amount, 10),
        adminFee: parseInt(values.fee, 10) || 0,
        note: t("wallets.transfer.note"),
      });
    } catch (err) {
      setError(errorText(t, err));
      return;
    }
    form.reset(emptyValues());
    setOpen(false);
  };

  return {
    form,
    onSubmit: (values: TransferValues) => run(() => onSubmit(values)),
    isOpen,
    setOpen,
    open,
    error,
    wallets,
    isPending: transferMutation.isPending || form.formState.isSubmitting,
  };
}
