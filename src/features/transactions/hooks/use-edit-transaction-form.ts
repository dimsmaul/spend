import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Transaction, Wallet } from "@/types";
import { normalizePrice } from "../receipt";
import { useUpdateTransaction } from "../query/queries";
import {
  makeEditTransactionSchema,
  type EditTransactionValues,
} from "../validation/transaction-schemas";
import { useTransactionGoalLink } from "./use-transaction-goal-link";
import { DEFAULT_CATEGORY, goalIdOrNull, saveErrorText, todayISO } from "./transactions-utils";

const emptyValues = (): EditTransactionValues => ({
  type: "EXPENSE",
  amount: "",
  description: "",
  date: "",
  category: DEFAULT_CATEGORY,
  wallet_id: "",
  goal_id: "",
});

export function useEditTransactionForm(wallets: Wallet[], goals: Goal[]) {
  const { t } = useI18n();
  const updateMutation = useUpdateTransaction();
  const schema = useMemo(() => makeEditTransactionSchema(t), [t]);

  const [isOpen, setOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isCalculatorOpen, setCalculatorOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<EditTransactionValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });
  const link = useTransactionGoalLink(form, wallets, goals, {
    fallbackToFirstWallet: false,
    active: isOpen,
  });

  const open = (tx: Transaction) => {
    setError(null);
    setEditingTx(tx);
    form.reset({
      description: tx.description,
      amount: tx.amount.toString(),
      category: tx.category,
      type: tx.type as EditTransactionValues["type"],
      wallet_id: tx.wallet_id,
      goal_id: tx.goal_id || "",
      date: tx.date || todayISO(),
    });
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setEditingTx(null);
  };

  const run = useSingleFlight();

  const onSubmit = (values: EditTransactionValues) =>
    run(async () => {
      if (!editingTx) return;
      setError(null);
      try {
        await updateMutation.mutateAsync({
          id: editingTx.id,
          description: values.description,
          amount: normalizePrice(values.amount),
          category: values.category,
          type: values.type,
          wallet_id: values.wallet_id,
          date: values.date || todayISO(),
          goal_id: goalIdOrNull(values.goal_id),        });
      } catch (err) {
        setError(saveErrorText(t, err));
        return;
      }
      close();
    });

  return {
    form,
    onSubmit,
    isOpen,
    setOpen: (next: boolean) => (next ? setOpen(true) : close()),
    open,
    close,
    editingTx,
    error,
    setError,
    isPending: updateMutation.isPending,
    isCalculatorOpen,
    setCalculatorOpen,
    applyCalculator: (result: number) => form.setValue("amount", result.toString()),
    ...link,
  };
}
