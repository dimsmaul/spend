import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { BudgetCategoryPicker } from "./budget-category-picker";
import type { useCreateBudgetForm } from "../hooks/use-create-budget-form";

interface CreateBudgetDialogProps {
  state: ReturnType<typeof useCreateBudgetForm>;
}

export const CreateBudgetDialog: React.FC<CreateBudgetDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("budget.createDialogTitle")}</DialogTitle>
        </DialogHeader>
        <form id="create-budget-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-4">
            <Controller
              name="category"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="create-budget-category">{t("budget.categoryName")}</FieldLabel>
                  <Input
                    {...field}
                    id="create-budget-category"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("budget.createCategoryPh")}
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
                  <FieldLabel htmlFor="create-budget-target">{t("budget.limitAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="create-budget-target"
                    type="number"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("budget.limitPh")}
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
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("budget.saveTarget")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
