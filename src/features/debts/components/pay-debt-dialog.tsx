import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { usePayDebtForm } from "../hooks/use-pay-debt-form";
import { remainingOf } from "../hooks/debt-utils";
import { WalletSelect } from "./wallet-select";

interface PayDebtDialogProps {
  state: ReturnType<typeof usePayDebtForm>;
  wallets: Wallet[];
}

export const PayDebtDialog: React.FC<PayDebtDialogProps> = ({ state, wallets }) => {
  const { t, formatCurrency } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={!!state.paying} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("debts.payTitle")}</DialogTitle>
        </DialogHeader>
        <form id="pay-debt-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3">
            {state.paying && (
              <p className="text-xs text-muted-foreground">
                {state.paying.person_name} —{" "}
                {t("debts.payRemaining", { amount: formatCurrency(remainingOf(state.paying)) })}
              </p>
            )}

            <Controller
              name="amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="pay-debt-amount">{t("debts.paymentAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="pay-debt-amount"
                    type="number"
                    min="0"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("debts.paymentAmountPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="wallet_id"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="pay-debt-wallet">{t("debts.payWallet")}</FieldLabel>
                  <WalletSelect id="pay-debt-wallet" wallets={wallets} value={field.value} onChange={field.onChange} />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="note"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="pay-debt-note">{t("debts.paymentNotes")}</FieldLabel>
                  <Input
                    {...field}
                    id="pay-debt-note"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("debts.paymentNotesPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            {state.error && (
              <p role="alert" className="text-xs text-destructive">
                {state.error}
              </p>
            )}
          </FieldGroup>

          <DialogFooter className="mt-3">
            <Button type="button" variant="ghost" onClick={state.close}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("debts.confirmPayment")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
