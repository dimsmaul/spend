import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { INDONESIAN_INSTITUTIONS } from "@/constants/banks";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { useLatestRates } from "@/features/currency";
import { useCurrencyStore } from "@/stores/currencyStore";
import { useCreateWallet, useUpdateWallet } from "../query/queries";
import { makeWalletSchema, type WalletFormValues } from "../validation/wallet-schemas";
import {
  DEFAULT_WALLET_FORM,
  errorText,
  institutionToType,
  matchInstitutionCode,
  toWalletFormResult,
} from "./wallet-utils";

/** The single wallet form used by both the "create" and the "edit" dialog. */
export function useWalletForm() {
  const { t } = useI18n();
  const createWalletMutation = useCreateWallet();
  const updateWalletMutation = useUpdateWallet();
  const schema = useMemo(() => makeWalletSchema(t), [t]);
  const run = useSingleFlight();

  const [isOpen, setOpen] = useState(false);
  const [editing, setEditing] = useState<Wallet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = useCurrencyStore((s) => s.base);
  const { data: rates = {} } = useLatestRates();
  // Only currencies with a saved rate: a row in one without a rate could not be converted.
  const currencyOptions = [base, ...Object.keys(rates).filter((c) => c !== base).sort()];

  const form = useForm<WalletFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_WALLET_FORM,
  });

  const openCreate = () => {
    setEditing(null);
    setError(null);
    form.reset(DEFAULT_WALLET_FORM);
    setOpen(true);
  };

  const openEdit = (w: Wallet) => {
    setEditing(w);
    setError(null);
    form.reset({
      institutionCode: matchInstitutionCode(w.name, w.type),
      type: w.type,
      name: w.name,
      accountNumber: w.accountNumber || w.account_number || "",
      balance: String(w.balance ?? 0),
      currency: w.currency || base,
    });
    setOpen(true);
  };

  const onInstitutionChange = (code: string) => {
    const prevInst = INDONESIAN_INSTITUTIONS.find((i) => i.code === form.getValues("institutionCode"));
    const inst = INDONESIAN_INSTITUTIONS.find((i) => i.code === code);
    const name = form.getValues("name");
    form.setValue("institutionCode", code);
    form.setValue("type", institutionToType(code));
    // Keep a user-typed label; only replace an empty one or one that was auto-filled.
    form.setValue("name", !name || name === prevInst?.name ? inst?.name ?? name : name);
  };

  const onSubmit = async (values: WalletFormValues) => {
    setError(null);
    const v = toWalletFormResult(values);
    try {
      if (editing) {
        await updateWalletMutation.mutateAsync({
          id: editing.id,
          wallet: {
            name: v.name,
            type: v.type,
            balance: v.balance,
            icon: v.icon,
            // "" clears the number; updateWallet turns it into NULL
            accountNumber: v.accountNumber ?? "",
          },
        });
      } else {
        await createWalletMutation.mutateAsync({
          name: v.name,
          type: v.type,
          balance: v.balance,
          currency: values.currency || base,
          icon: v.icon,
          account_number: v.accountNumber,
          accountNumber: v.accountNumber,
        });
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
    onSubmit: (values: WalletFormValues) => run(() => onSubmit(values)),
    onInstitutionChange,
    isOpen,
    setOpen,
    editing,
    openCreate,
    openEdit,
    error,
    base,
    currencyOptions,
    isPending: createWalletMutation.isPending || updateWalletMutation.isPending || form.formState.isSubmitting,
  };
}
