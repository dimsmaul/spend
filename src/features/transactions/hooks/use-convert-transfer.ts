import { useMemo, useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction, Wallet } from "@/types";
import { useMergeTransfer, useUpdateTransaction } from "../query/queries";
import { buildConvertParams, buildRevertParams, findTransferMatches } from "../query/transfer-convert";
import { keyedErrorText } from "./transactions-utils";

/** "Convert to transfer" dialog (with the option to merge the matching row of the other wallet) and "convert back". */
export function useConvertTransfer(wallets: Wallet[], transactions: Transaction[]) {
  const { t } = useI18n();
  const updateMutation = useUpdateTransaction();
  const mergeMutation = useMergeTransfer();
  const run = useSingleFlight();

  const [tx, setTx] = useState<Transaction | null>(null);
  const [otherWalletId, setOtherWalletId] = useState("");
  const [fee, setFee] = useState("");
  const [mergeId, setMergeId] = useState(""); // "" = just convert
  const [error, setError] = useState<string | null>(null);

  const matches = useMemo(
    () => (tx ? findTransferMatches(tx, transactions).filter((m) => m.wallet_id === otherWalletId) : []),
    [tx, transactions, otherWalletId]
  );
  const merging = matches.find((m) => m.id === mergeId) ?? null;

  const open = (target: Transaction) => {
    setTx(target);
    setOtherWalletId("");
    setFee("");
    setMergeId("");
    setError(null);
  };
  const close = () => setTx(null);

  const pickWallet = (walletId: string) => {
    setOtherWalletId(walletId);
    setMergeId("");
  };

  /** true when the dialog should close */
  const submit = () =>
    run(async () => {
      if (!tx) return false;
      setError(null);
      try {
        if (merging) {
          const [expense, income] = tx.type === "EXPENSE" ? [tx, merging] : [merging, tx];
          await mergeMutation.mutateAsync({ expense, income });
        } else {
          await updateMutation.mutateAsync(buildConvertParams(tx, otherWalletId, Number(fee) || 0));
        }
      } catch (err) {
        setError(keyedErrorText(t, err));
        return false;
      }
      close();
      return true;
    });

  /** Undo a conversion; returns an error text, or null when it worked. */
  const revert = (transfer: Transaction, as: "EXPENSE" | "INCOME") =>
    run(async () => {
      try {
        await updateMutation.mutateAsync(buildRevertParams(transfer, as));
        return null;
      } catch (err) {
        return keyedErrorText(t, err);
      }
    }, `revert:${transfer.id}`);

  return {
    tx,
    isOpen: tx !== null,
    open,
    close,
    wallets: tx ? wallets.filter((w) => w.id !== tx.wallet_id) : wallets,
    otherWalletId,
    pickWallet,
    fee,
    setFee,
    matches,
    mergeId,
    setMergeId,
    merging,
    error,
    submit,
    revert,
    isPending: updateMutation.isPending || mergeMutation.isPending,
  };
}
