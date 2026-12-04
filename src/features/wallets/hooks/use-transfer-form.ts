import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { useTransferWallets } from "../query/queries";
import { makeTransferSchema, type TransferValues } from "../validation/wallet-schemas";
import { useCurrencyStore } from "@/stores/currencyStore";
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
    toAmount: "",
    fee: "0",
  });

  const form = useForm<TransferValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });

  const base = useCurrencyStore((s) => s.base);
  const [fromId, toId, amount, toAmount] = useWatch({ control: form.control, name: ["from", "to", "amount", "toAmount"] });
  const fromCurrency = wallets.find((w) => w.id === fromId)?.currency || base;
  const toCurrency = wallets.find((w) => w.id === toId)?.currency || base;
  const crossCurrency = fromCurrency !== toCurrency;
  // What one unit sent buys on the other side, from the two amounts typed (the bank's own rate).
  const impliedRate = crossCurrency && Number(amount) > 0 && Number(toAmount) > 0 ? Number(toAmount) / Number(amount) : null;

  const open = () => {
    setError(null);
    form.reset(emptyValues());
    setOpen(true);
  };

  const onSubmit = async (values: TransferValues) => {
    setError(null);
    if (crossCurrency && !(Number(values.toAmount) > 0)) {
      setError(t("transactions.errors.toAmountRequired"));
      return;
    }
    try {
      await transferMutation.mutateAsync({
        fromWalletId: values.from,
        toWalletId: values.to,
        amount: Number(values.amount),
        ...(crossCurrency ? { toAmount: Number(values.toAmount) } : {}),
        adminFee: Number(values.fee) || 0,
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
    fromCurrency,
    toCurrency,
    crossCurrency,
    impliedRate,
    isPending: transferMutation.isPending || form.formState.isSubmitting,
  };
}
