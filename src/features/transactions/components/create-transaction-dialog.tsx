import React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { useCreateTransactionForm } from "../hooks/use-create-transaction-form";
import { TransactionFields } from "./transaction-fields";

interface CreateTransactionDialogProps {
  state: ReturnType<typeof useCreateTransactionForm>;
  wallets: Wallet[];
}

export const CreateTransactionDialog: React.FC<CreateTransactionDialogProps> = ({ state, wallets }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("transactions.manualTitle")}</DialogTitle>
        </DialogHeader>
        <form id="create-transaction-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <TransactionFields state={state} wallets={wallets} variant="create" />

          {state.error && (
            <p role="alert" className="text-xs text-destructive mt-3">
              {state.error}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending || form.formState.isSubmitting} className="gap-1.5">
              {(state.isPending || form.formState.isSubmitting) && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("transactions.saveTx")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
