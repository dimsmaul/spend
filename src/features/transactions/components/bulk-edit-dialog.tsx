import React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { skipCounts } from "../domain/bulk-plan";
import type { BulkSelectState } from "../hooks/use-bulk-select";

interface BulkEditDialogProps {
  state: BulkSelectState;
  wallets: Wallet[];
  categoryOptions: string[];
}

/** Confirm step: pick the new value, see how many rows change and which are skipped, then apply. */
export const BulkEditDialog: React.FC<BulkEditDialogProps> = ({ state, wallets, categoryOptions }) => {
  const { t } = useI18n();
  const { action, plan } = state;
  const skipped = plan ? Object.entries(skipCounts(plan)) : [];
  const pickingWallet = action === "wallet" || action === "transfer";
  const valueLabel = pickingWallet ? t("transactions.bulk.pickWallet") : t("transactions.bulk.pickCategory");
  const merges = plan?.changes.filter((c) => c.mergedWith).length ?? 0;
  const converts = plan?.changes.filter((c) => c.params?.type === "TRANSFER" && !c.mergedWith).length ?? 0;

  return (
    <Dialog open={!!action} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md" data-testid="bulk-edit-dialog">
        {action && (
          <>
            <DialogHeader>
              <DialogTitle>{t(`transactions.bulk.titles.${action}`)}</DialogTitle>
              <DialogDescription>{t("transactions.bulk.selected", { count: state.selectedIds.length })}</DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2 text-sm">
              {(action === "category" || pickingWallet) && (
                <Field className="gap-1">
                  <FieldLabel htmlFor="bulk-value" className="text-xs font-medium text-muted-foreground">
                    {valueLabel}
                  </FieldLabel>
                  <Select value={state.value} onValueChange={(v) => v && state.setValue(String(v))}>
                    <SelectTrigger id="bulk-value" aria-label={valueLabel}>
                      <SelectValue placeholder={valueLabel}>
                        {pickingWallet ? wallets.find((w) => w.id === state.value)?.name : state.value}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {pickingWallet
                        ? wallets.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))
                        : categoryOptions.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {action === "date" && (
                <Field className="gap-1">
                  <FieldLabel htmlFor="bulk-value" className="text-xs font-medium text-muted-foreground">
                    {t("transactions.bulk.pickDate")}
                  </FieldLabel>
                  <DatePicker id="bulk-value" value={state.value} onChange={state.setValue} placeholder={t("transactions.bulk.pickDate")} />
                </Field>
              )}

              {action === "transfer" && (
                <Field className="gap-1">
                  <FieldLabel htmlFor="bulk-fee" className="text-xs font-medium text-muted-foreground">
                    {t("transactions.convert.adminFee")}
                  </FieldLabel>
                  <Input
                    id="bulk-fee"
                    type="number"
                    min="0"
                    value={state.fee}
                    onChange={(e) => state.setFee(e.target.value)}
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">{t("transactions.bulk.transferHint")}</p>
                </Field>
              )}

              {state.planError && <p className="text-xs text-destructive">{state.planError}</p>}

              {plan && (
                <div className="space-y-1" data-testid="bulk-preview">
                  <p className="font-medium">
                    {plan.changes.length === 0
                      ? t("transactions.bulk.nothing")
                      : action === "transfer"
                        ? t("transactions.bulk.willTransfer", { converts, merges })
                        : t(action === "delete" ? "transactions.bulk.willDelete" : "transactions.bulk.willChange", {
                            count: plan.changes.length,
                          })}
                  </p>
                  {/* The deleted half may not be ticked or even shown: name every pair. */}
                  {plan.changes
                    .filter((c) => c.mergedInto)
                    .map((c) => {
                      const kept = plan.changes.find((k) => k.id === c.mergedInto)!.before;
                      return (
                        <p key={c.id} className="text-xs text-muted-foreground">
                          {t("transactions.bulk.mergePair", {
                            kept: kept.description,
                            deleted: c.before.description,
                            date: c.before.date,
                          })}
                        </p>
                      );
                    })}
                  {skipped.map(([reason, count]) => (
                    <p key={reason} className="text-xs text-muted-foreground">
                      {t(`transactions.bulk.skip.${reason}`, { count })}
                    </p>
                  ))}
                  {action === "delete" && plan.changes.length > 0 && (
                    <p className="text-xs text-destructive">{t("transactions.bulk.deleteNote")}</p>
                  )}
                </div>
              )}

              {state.error && (
                <p role="alert" className="text-xs text-destructive">
                  {state.error}
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={state.close} disabled={state.applying}>
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                variant={action === "delete" ? "destructive" : "default"}
                onClick={() => void state.apply()}
                disabled={!plan || plan.changes.length === 0 || state.applying}
                data-testid="bulk-apply"
              >
                {state.applying && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                {t(state.applying ? "transactions.bulk.applying" : "transactions.bulk.apply")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
