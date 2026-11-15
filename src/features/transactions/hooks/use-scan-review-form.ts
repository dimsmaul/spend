import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import type { Goal, Wallet } from "@/types";
import { normalizePrice, normalizeDate, type ScannedReceipt } from "../receipt";
import { useCreateTransaction } from "../query/queries";
import { makeScanReviewSchema, type ScanReviewValues } from "../validation/transaction-schemas";
import { useTransactionGoalLink } from "./use-transaction-goal-link";
import { DEFAULT_CATEGORY, findWallet, goalIdOrNull, saveErrorText, todayISO } from "./transactions-utils";

const emptyValues = (): ScanReviewValues => ({
  store_name: "",
  total: "",
  date: "",
  category: DEFAULT_CATEGORY,
  wallet_id: "",
  goal_id: "",
});

interface Options {
  wallets: Wallet[];
  goals: Goal[];
  scanError: string | null;
  setScanError: (message: string | null) => void;
  /** called after the receipt was saved */
  onSaved: () => void;
}

/** Editable review form shown after a receipt scan. Errors surface in the scan error banner. */
export function useScanReviewForm({ wallets, goals, scanError, setScanError, onSaved }: Options) {
  const { t } = useI18n();
  const createMutation = useCreateTransaction();
  const schema = useMemo(() => makeScanReviewSchema(t), [t]);
  const [showRawOcr, setShowRawOcr] = useState(false);

  const form = useForm<ScanReviewValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyValues(),
  });
  const link = useTransactionGoalLink(form, wallets, goals);
  const [storeName, total] = useWatch({ control: form.control, name: ["store_name", "total"] });

  // Editing any field clears a previous error banner.
  useEffect(() => {
    const sub = form.watch(() => {
      if (scanError) setScanError(null);
    });
    return () => sub.unsubscribe();
  }, [form, scanError, setScanError]);

  const fill = (result: ScannedReceipt) => {
    form.reset({
      ...form.getValues(),
      store_name: result.storeName,
      total: result.total.toString(),
      date: result.date || todayISO(),
      category: result.category || DEFAULT_CATEGORY,
      wallet_id: form.getValues("wallet_id") || wallets[0]?.id || "",
    });
  };

  const clear = () => {
    form.reset(emptyValues());
    setShowRawOcr(false);
  };

  const run = useSingleFlight();

  const onSubmit = (values: ScanReviewValues) =>
    run(async () => {
      const selectedWallet = findWallet(wallets, values.wallet_id);
      if (!selectedWallet && wallets.length === 0) {
        setScanError(t("transactions.errNoWallet"));
        return;
      }

      try {
        await createMutation.mutateAsync({
          description: values.store_name.trim(),
          amount: normalizePrice(values.total),
          category: values.category,
          type: "EXPENSE",
          wallet_id: selectedWallet ? selectedWallet.id : "",
          date: normalizeDate(values.date) || todayISO(),
          goal_id: goalIdOrNull(values.goal_id),        });
        onSaved();
      } catch (err) {
        setScanError(saveErrorText(t, err));
      }
    });

  const onInvalid = (errors: FieldErrors<ScanReviewValues>) => {
    const first = errors.store_name?.message || errors.total?.message;
    if (first) setScanError(first);
  };

  return {
    form,
    onSubmit,
    onInvalid,
    fill,
    clear,
    showRawOcr,
    setShowRawOcr,
    isPending: createMutation.isPending,
    canSave: Boolean(storeName.trim() && total),
    ...link,
  };
}
