import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { useTransferForm } from "../hooks/use-transfer-form";

interface TransferDialogProps {
  state: ReturnType<typeof useTransferForm>;
}

export const TransferDialog: React.FC<TransferDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit, wallets } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("wallets.transfer.title")}</DialogTitle>
        </DialogHeader>
        <form id="transfer-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3.5">
            <div className="grid grid-cols-2 gap-3">
              {(["from", "to"] as const).map((name) => (
                <Controller
                  key={name}
                  name={name}
                  control={form.control}
                  render={({ field }) => (
                    <Field>
                      <FieldLabel htmlFor={`transfer-${name}`}>{t(`wallets.transfer.${name}`)}</FieldLabel>
                      <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                        <SelectTrigger id={`transfer-${name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {wallets.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
              ))}
            </div>

            <Controller
              name="amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="transfer-amount">
                    {t("wallets.transfer.amount", { currency: state.fromCurrency })}
                  </FieldLabel>
                  <Input
                    {...field}
                    id="transfer-amount"
                    type="number"
                    step="any"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("wallets.transfer.amountPlaceholder")}
                    autoComplete="off"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            {state.crossCurrency && (
              <Controller
                name="toAmount"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="transfer-to-amount">
                      {t("wallets.transfer.received", { currency: state.toCurrency })}
                    </FieldLabel>
                    <Input {...field} id="transfer-to-amount" type="number" step="any" autoComplete="off" />
                    <p className="text-xs text-muted-foreground">
                      {state.impliedRate
                        ? t("wallets.transfer.rate", {
                            from: state.fromCurrency,
                            to: state.toCurrency,
                            rate: state.impliedRate.toLocaleString(undefined, { maximumSignificantDigits: 6 }),
                          })
                        : t("wallets.transfer.receivedHint")}
                    </p>
                  </Field>
                )}
              />
            )}

            <Controller
              name="fee"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="transfer-fee">{t("wallets.transfer.fee", { currency: state.fromCurrency })}</FieldLabel>
                  <Input
                    {...field}
                    id="transfer-fee"
                    type="number"
                    aria-invalid={fieldState.invalid}
                    placeholder={t("wallets.transfer.feePlaceholder")}
                    autoComplete="off"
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

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("wallets.transfer.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
