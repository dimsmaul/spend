import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Wallet } from "@/types";
import { useCategorySuggestion } from "@/features/categories";
import { normalizePrice } from "../receipt";
import { useCreateTransaction } from "../query/queries";
import {
  makeCreateTransactionSchema,
  type CreateTransactionValues,
} from "../validation/transaction-schemas";
import { useTransactionGoalLink } from "./use-transaction-goal-link";
import { DEFAULT_CATEGORY, findWallet, goalIdOrNull, saveErrorText, todayISO } from "./transactions-utils";

const emptyValues = (): CreateTransactionValues => ({
  type: "EXPENSE",
  amount: "",
  description: "",
  date: todayISO(),
  category: DEFAULT_CATEGORY,
  wallet_id: "",
  goal_id: "",
});

export function useCreateTransactionForm(wallets: Wallet[], goals: Goal[], initialOpen: boolean) {
  const { t } = useI18n();
  const createMutation = useCreateTransaction();
  const schema = useMemo(() => makeCreateTransactionSchema(t), [t]);

  const [isOpen, setOpen] = useState(initialOpen);
  const [isCalculatorOpen, setCalculatorOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CreateTransactionValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });
  const link = useTransactionGoalLink(form, wallets, goals);
  useCategorySuggestion(form);

  const open = () => setOpen(true);

  const run = useSingleFlight();

  const onSubmit = (values: CreateTransactionValues) =>
    run(async () => {
      setError(null);
      const selectedWallet = findWallet(wallets, values.wallet_id);
      try {
        await createMutation.mutateAsync({
          description: values.description,
          amount: normalizePrice(values.amount),
          category: values.category,
          type: values.type,
          wallet_id: selectedWallet ? selectedWallet.id : "",
          date: values.date || todayISO(),
          goal_id: goalIdOrNull(values.goal_id),        });
      } catch (err) {
        setError(saveErrorText(t, err));
        return;
      }
      form.reset({ ...values, description: "", amount: "", goal_id: "", date: todayISO() });
      setOpen(false);
    });

  return {
    form,
    onSubmit,
    isOpen,
    setOpen,
    open,
    error,
    isPending: createMutation.isPending,
    isCalculatorOpen,
    setCalculatorOpen,
    applyCalculator: (result: number) => form.setValue("amount", result.toString()),
    ...link,
  };
}
