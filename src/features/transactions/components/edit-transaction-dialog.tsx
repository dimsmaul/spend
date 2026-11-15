import React from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { useEditTransactionForm } from "../hooks/use-edit-transaction-form";
import { TransactionFields } from "./transaction-fields";

interface EditTransactionDialogProps {
  state: ReturnType<typeof useEditTransactionForm>;
  wallets: Wallet[];
  onDelete: () => void;
  isDeleting: boolean;
}

export const EditTransactionDialog: React.FC<EditTransactionDialogProps> = ({
  state,
  wallets,
  onDelete,
  isDeleting,
}) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("transactions.editTx")}</DialogTitle>
        </DialogHeader>
        <form id="edit-transaction-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <TransactionFields state={state} wallets={wallets} variant="edit" />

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
              <Button
                type="submit"
                data-testid="save-edit-tx-btn"
                disabled={state.isPending || form.formState.isSubmitting}
                className="gap-1.5"
              >
                {state.isPending || form.formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {t("transactions.saveChanges")}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
