import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { BudgetCategoryPicker } from "./budget-category-picker";
import type { useEditBudgetForm } from "../hooks/use-edit-budget-form";

interface EditBudgetDialogProps {
  state: ReturnType<typeof useEditBudgetForm>;
}

export const EditBudgetDialog: React.FC<EditBudgetDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={!!state.editing} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("budget.editDialogTitle")}</DialogTitle>
        </DialogHeader>
        <form id="edit-budget-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-4">
            <Controller
              name="category"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-budget-category">{t("budget.categoryName")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-budget-category"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("budget.editCategoryPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="target"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-budget-target">{t("budget.newLimitAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-budget-target"
                    type="number"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("budget.newLimitPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="category_ids"
              control={form.control}
              render={({ field }) => <BudgetCategoryPicker value={field.value} onChange={field.onChange} />}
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
              {t("budget.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
