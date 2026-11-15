import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import type { useDepositGoalForm } from "../hooks/use-deposit-goal-form";
import { goalRemaining } from "../query/goals";

interface DepositGoalDialogProps {
  state: ReturnType<typeof useDepositGoalForm>;
}

export const DepositGoalDialog: React.FC<DepositGoalDialogProps> = ({ state }) => {
  const { t, formatCurrency } = useI18n();
  const { form, onSubmit, depositing } = state;

  return (
    <Dialog open={!!depositing} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("goals.deposit.title", { name: depositing?.name ?? "" })}</DialogTitle>
        </DialogHeader>
        <form id="deposit-goal-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3">
            {depositing && (
              <p className="text-xs text-muted-foreground">
                {t("goals.remainingLine", {
                  amount: formatCurrency(goalRemaining(depositing.current_amount, depositing.target_amount)),
                })}
              </p>
            )}

            <Controller
              name="amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="deposit-goal-amount">{t("goals.deposit.amount")}</FieldLabel>
                  <Input
                    {...field}
                    id="deposit-goal-amount"
                    type="number"
                    min="0"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("goals.deposit.amountPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <p className="text-xs text-muted-foreground">{t("goals.deposit.note")}</p>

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
              {t("goals.deposit.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
