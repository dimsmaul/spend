import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { useI18n } from "@/i18n/useI18n";
import type { useEditDebtForm } from "../hooks/use-edit-debt-form";

interface EditDebtDialogProps {
  state: ReturnType<typeof useEditDebtForm>;
}

export const EditDebtDialog: React.FC<EditDebtDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={!!state.editing} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("debts.editTitle")}</DialogTitle>
        </DialogHeader>
        <form id="edit-debt-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3">
            <Controller
              name="person_name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-debt-person-name">{t("debts.partyName")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-debt-person-name"
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="due_date"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-debt-due-date">{t("debts.dueDateLabel")}</FieldLabel>
                  <DatePicker
                    id="edit-debt-due-date"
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
                  <FieldLabel htmlFor="edit-debt-notes">{t("debts.notes")}</FieldLabel>
                  <Input {...field} id="edit-debt-notes" aria-invalid={fieldState.invalid} autoComplete="off" />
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
              {t("debts.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
