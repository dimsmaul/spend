import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { useI18n } from "@/i18n/useI18n";
import type { useEditGoalForm } from "../hooks/use-edit-goal-form";

interface EditGoalDialogProps {
  state: ReturnType<typeof useEditGoalForm>;
}

export const EditGoalDialog: React.FC<EditGoalDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit, wallets } = state;

  return (
    <Dialog open={!!state.editing} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("goals.editDialogTitle")}</DialogTitle>
        </DialogHeader>
        <form id="edit-goal-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3.5">
            <div className="grid grid-cols-4 gap-2">
              <Controller
                name="emoji"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid} className="col-span-1">
                    <FieldLabel htmlFor="edit-goal-emoji">{t("goals.emoji")}</FieldLabel>
                    <Input
                      {...field}
                      id="edit-goal-emoji"
                      aria-invalid={fieldState.invalid}
                      autoComplete="off"
                      className="text-center text-lg"
                    />
                  </Field>
                )}
              />
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid} className="col-span-3">
                    <FieldLabel htmlFor="edit-goal-name">{t("goals.goalName")}</FieldLabel>
                    <Input
                      {...field}
                      id="edit-goal-name"
                      aria-invalid={fieldState.invalid}
                      placeholder={t("goals.goalNamePh")}
                      autoComplete="off"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            <Controller
              name="target_amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-goal-target">{t("goals.targetAmount")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-goal-target"
                    type="number"
                    min="0"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("goals.targetAmountPh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="deadline"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="edit-goal-deadline">{t("goals.targetDate")}</FieldLabel>
                  <DatePicker
                    id="edit-goal-deadline"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("goals.pickTargetDate")}
                  />
                </Field>
              )}
            />

            <Controller
              name="wallet_ids"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel>{t("goals.connectWallets")}</FieldLabel>
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                    {wallets.map((w) => {
                      const isChecked = field.value.includes(w.id);
                      return (
                        <Label
                          key={w.id}
                          className={`flex items-center gap-2 p-2 rounded border text-xs cursor-pointer transition-colors ${
                            isChecked ? "bg-primary/5 border-primary" : "hover:bg-muted/50"
                          }`}
                        >
                          <Checkbox
                            data-testid={`edit-goal-wallet-checkbox-${w.id}`}
                            checked={isChecked}
                            onCheckedChange={() =>
                              field.onChange(
                                isChecked ? field.value.filter((id) => id !== w.id) : [...field.value, w.id]
                              )
                            }
                          />
                          <span className="truncate font-medium">{w.name}</span>
                        </Label>
                      );
                    })}
                  </div>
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
              {t("goals.saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
