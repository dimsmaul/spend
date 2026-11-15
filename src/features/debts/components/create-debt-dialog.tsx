import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { useCreateDebtForm } from "../hooks/use-create-debt-form";
import { WalletSelect } from "./wallet-select";

interface CreateDebtDialogProps {
  state: ReturnType<typeof useCreateDebtForm>;
  wallets: Wallet[];
}

export const CreateDebtDialog: React.FC<CreateDebtDialogProps> = ({ state, wallets }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("debts.createTitle")}</DialogTitle>
        </DialogHeader>
        <form id="create-debt-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3">
            <Controller
              name="type"
              control={form.control}
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={field.value === "RECEIVABLE" ? "default" : "outline"}
                    size="sm"
                    onClick={() => field.onChange("RECEIVABLE")}
                  >
                    {t("debts.typeReceivable")}
                  </Button>
                  <Button
                    type="button"
                    variant={field.value === "PAYABLE" ? "default" : "outline"}
                    size="sm"
                    onClick={() => field.onChange("PAYABLE")}
                  >
                    {t("debts.typePayable")}
                  </Button>
                </div>
              )}
            />

            <Controller
              name="person_name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-debt-person-name">{t("debts.partyName")}</FieldLabel>
                  <Input
                    {...field}
                    id="create-debt-person-name"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("debts.partyPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-debt-amount">{t("debts.totalAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="create-debt-amount"
                    type="number"
                    min="0"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("debts.totalPh")}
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
                  <FieldLabel htmlFor="create-debt-wallet">{t("debts.sourceWallet")}</FieldLabel>
                  <WalletSelect id="create-debt-wallet" wallets={wallets} value={field.value} onChange={field.onChange} />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="due_date"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-debt-due-date">{t("debts.dueDateLabel")}</FieldLabel>
                  <DatePicker
                    id="create-debt-due-date"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("debts.pickDueDate")}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="notes"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-debt-notes">{t("debts.notes")}</FieldLabel>
                  <Input
                    {...field}
                    id="create-debt-notes"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("debts.notesPh")}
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
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("debts.saveRecord")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
