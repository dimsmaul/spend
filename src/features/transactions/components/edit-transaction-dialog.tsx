import React from "react";
import { ArrowLeftRight, Check, Loader2, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction, Wallet } from "@/types";
import type { useEditTransactionForm } from "../hooks/use-edit-transaction-form";
import { TransactionFields } from "./transaction-fields";

interface EditTransactionDialogProps {
  state: ReturnType<typeof useEditTransactionForm>;
  wallets: Wallet[];
  onDelete: () => void;
  isDeleting: boolean;
  /** both act on the saved transaction and close this dialog */
  onMakeRecurring?: (tx: Transaction) => void;
  onConvertToTransfer?: (tx: Transaction) => void;
  onRevertTransfer?: (tx: Transaction, as: "EXPENSE" | "INCOME") => void;
}

export const EditTransactionDialog: React.FC<EditTransactionDialogProps> = ({
  state,
  wallets,
  onDelete,
  isDeleting,
  onMakeRecurring,
  onConvertToTransfer,
  onRevertTransfer,
}) => {
  const { t, formatCurrency } = useI18n();
  const { form, onSubmit } = state;
  const tx = state.editingTx;
  const isTransfer = tx?.type === "TRANSFER";
  const walletName = (id?: string | null) => wallets.find((w) => w.id === id)?.name;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("transactions.editTx")}</DialogTitle>
        </DialogHeader>
        <form id="edit-transaction-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          {isTransfer && tx ? (
            <div className="space-y-3" data-testid="edit-transfer-summary">
              <p className="text-sm font-medium">{tx.description}</p>
              <p className="text-sm">
                {t("transactions.transferFromTo", {
                  from: tx.wallet_name || walletName(tx.wallet_id) || "-",
                  to: walletName(tx.to_wallet_id) || "-",
                })}
                {" · "}
                {formatCurrency(tx.amount)}
                {" · "}
                {tx.date}
              </p>
              {!!tx.admin_fee && (
                <p className="text-xs text-muted-foreground">{t("transactions.transferFee", { amount: formatCurrency(tx.admin_fee) })}</p>
              )}
              <p className="text-xs text-muted-foreground">{t("transactions.transferEditHint")}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" data-testid="revert-expense-btn" onClick={() => onRevertTransfer?.(tx, "EXPENSE")}>
                  {t("transactions.revertExpense")}
                </Button>
                <Button type="button" variant="outline" size="sm" data-testid="revert-income-btn" onClick={() => onRevertTransfer?.(tx, "INCOME")}>
                  {t("transactions.revertIncome")}
                </Button>
              </div>
            </div>
          ) : (
            <TransactionFields state={state} wallets={wallets} variant="edit" />
          )}

          {tx && (onMakeRecurring || (onConvertToTransfer && !isTransfer)) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {onMakeRecurring && (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" data-testid="make-recurring-btn" onClick={() => onMakeRecurring(tx)}>
                  <Repeat className="h-3.5 w-3.5" /> {t("transactions.makeRecurring")}
                </Button>
              )}
              {onConvertToTransfer && !isTransfer && (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" data-testid="convert-transfer-btn" onClick={() => onConvertToTransfer(tx)}>
                  <ArrowLeftRight className="h-3.5 w-3.5" /> {t("transactions.convertToTransfer")}
                </Button>
              )}
            </div>
          )}

          {state.error && (
            <p role="alert" className="text-xs text-destructive mt-3">
              {state.error}
            </p>
          )}

          <DialogFooter className="flex flex-row items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="destructive"
              size="icon"
              data-testid="delete-tx-btn"
              aria-label={t("transactions.deleteTx")}
              title={t("transactions.deleteTx")}
              onClick={onDelete}
              disabled={isDeleting || state.isPending || form.formState.isSubmitting}
            >
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              <span className="sr-only">{t("transactions.deleteTx")}</span>
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={state.close}>
                {t("common.cancel")}
              </Button>
              {!isTransfer && (
              <Button
                type="submit"
                data-testid="save-edit-tx-btn"
                disabled={state.isPending || form.formState.isSubmitting}
                className="gap-1.5"
              >
                {state.isPending || form.formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {t("transactions.saveChanges")}
              </Button>
              )}
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
