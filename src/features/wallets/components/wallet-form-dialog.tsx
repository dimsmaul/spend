import React from "react";
import { Controller, useWatch } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INDONESIAN_INSTITUTIONS } from "@/constants/banks";
import { useI18n } from "@/i18n/useI18n";
import type { useWalletForm } from "../hooks/use-wallet-form";

interface WalletFormDialogProps {
  state: ReturnType<typeof useWalletForm>;
}

/** The single wallet dialog used by both "create" and "edit". */
export const WalletFormDialog: React.FC<WalletFormDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit, editing } = state;
  const currency = useWatch({ control: form.control, name: "currency" }) || state.base;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? t("wallets.editTitle") : t("wallets.addTitle")}</DialogTitle>
        </DialogHeader>
        <form id="wallet-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3.5">
            <Controller
              name="institutionCode"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="wallet-institution">{t("wallets.form.institution")}</FieldLabel>
                  <Select value={field.value} onValueChange={(val) => val && state.onInstitutionChange(val)}>
                    <SelectTrigger id="wallet-institution">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {INDONESIAN_INSTITUTIONS.map((inst) => (
                        <SelectItem key={inst.code} value={inst.code}>
                          {inst.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            <Controller
              name="type"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="wallet-type">{t("wallets.form.type")}</FieldLabel>
                  <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                    <SelectTrigger id="wallet-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BANK">{t("wallets.types.BANK")}</SelectItem>
                      <SelectItem value="E_WALLET">{t("wallets.types.E_WALLET")}</SelectItem>
                      <SelectItem value="CASH">{t("wallets.types.CASH")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="wallet-name">{t("wallets.form.label")}</FieldLabel>
                  <Input
                    {...field}
                    id="wallet-name"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("wallets.form.labelPlaceholder")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="accountNumber"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="wallet-account-number">{t("wallets.form.accountNumber")}</FieldLabel>
                  <Input
                    {...field}
                    id="wallet-account-number"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("wallets.form.accountNumberPlaceholder")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="currency"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="wallet-currency">{t("wallets.form.currency")}</FieldLabel>
                  <Select
                    value={field.value || state.base}
                    disabled={!!editing}
                    onValueChange={(val) => val && field.onChange(val)}
                  >
                    <SelectTrigger id="wallet-currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {state.currencyOptions.map((code) => (
                        <SelectItem key={code} value={code}>
                          {code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {editing && <p className="text-xs text-muted-foreground">{t("wallets.form.currencyFixed")}</p>}
                </Field>
              )}
            />

            <Controller
              name="balance"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="wallet-balance">
                    {editing
                      ? t("wallets.form.currentBalance", { currency })
                      : t("wallets.form.initialBalance", { currency })}
                  </FieldLabel>
                  <Input
                    {...field}
                    id="wallet-balance"
                    type="number"
                    step="any"
                    aria-invalid={fieldState.invalid}
                    placeholder="0"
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

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {editing ? t("wallets.editSubmit") : t("wallets.addSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
