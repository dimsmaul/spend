import React from "react";
import { Controller, useWatch } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TransactionTypeToggle } from "@/components/transaction-type-toggle";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import { useCategories } from "@/features/categories";
import type { useRecurringForm } from "../hooks/use-recurring-form";

interface RecurringFormDialogProps {
  state: ReturnType<typeof useRecurringForm>;
}

export const RecurringFormDialog: React.FC<RecurringFormDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit, wallets, editing } = state;
  const { data: categories = [] } = useCategories();
  const type = useWatch({ control: form.control, name: "type" });

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? t("recurring.editDialogTitle") : t("recurring.createDialogTitle")}</DialogTitle>
        </DialogHeader>
        <form id="recurring-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3.5">
            <Controller
              name="type"
              control={form.control}
              render={({ field }) => (
                <TransactionTypeToggle value={field.value} onChange={field.onChange} withTransfer />
              )}
            />

            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="recurring-name">{t("recurring.expenseName")}</FieldLabel>
                  <Input
                    {...field}
                    id="recurring-name"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("recurring.namePh")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <Controller
                name="amount"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="recurring-amount">{t("recurring.amount")}</FieldLabel>
                    <Input
                      {...field}
                      id="recurring-amount"
                      type="number"
                      min="0"
                      aria-invalid={fieldState.invalid}
                      placeholder={t("recurring.amountPh")}
                      autoComplete="off"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              <Controller
                name="category"
                control={form.control}
                render={({ field }) => {
                  // the categories table is the source; the current value stays selectable (e.g. a legacy name)
                  const names = categories.map((c) => c.name);
                  const options = field.value && !names.includes(field.value) ? [field.value, ...names] : names;
                  return (
                    <Field>
                      <FieldLabel htmlFor="recurring-category">{t("recurring.category")}</FieldLabel>
                      <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                        <SelectTrigger id="recurring-category">
                          <SelectValue placeholder={t("recurring.categoryPh")} />
                        </SelectTrigger>
                        <SelectContent>
                          {options.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  );
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Controller
                name="interval"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="recurring-interval">{t("recurring.interval")}</FieldLabel>
                    <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                      <SelectTrigger id="recurring-interval">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MONTHLY">{t("recurring.monthly")}</SelectItem>
                        <SelectItem value="WEEKLY">{t("recurring.weekly")}</SelectItem>
                        <SelectItem value="YEARLY">{t("recurring.yearly")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />

              <Controller
                name="wallet_id"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="recurring-wallet">{t("recurring.sourceWallet")}</FieldLabel>
                    <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                      <SelectTrigger id="recurring-wallet">
                        <SelectValue placeholder={t("recurring.pickWallet")} />
                      </SelectTrigger>
                      <SelectContent>
                        {wallets.map((w) => (
                          <SelectItem key={w.id} value={w.id}>
                            {w.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {type === "TRANSFER" && (
              <div className="grid grid-cols-2 gap-3">
                <Controller
                  name="to_wallet_id"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="recurring-to-wallet">{t("recurring.toWallet")}</FieldLabel>
                      <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                        <SelectTrigger id="recurring-to-wallet">
                          <SelectValue placeholder={t("recurring.pickToWallet")} />
                        </SelectTrigger>
                        <SelectContent>
                          {wallets.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
                <Controller
                  name="admin_fee"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="recurring-admin-fee">{t("recurring.adminFee")}</FieldLabel>
                      <Input
                        {...field}
                        id="recurring-admin-fee"
                        type="number"
                        min="0"
                        aria-invalid={fieldState.invalid}
                        autoComplete="off"
                      />
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
              </div>
            )}

            <Controller
              name="next_due_date"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="recurring-next-date">{t("recurring.nextBillingDate")}</FieldLabel>
                  <DatePicker
                    id="recurring-next-date"
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={t("recurring.pickDate")}
                  />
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
              {editing ? t("recurring.saveChanges") : t("recurring.saveSchedule")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
