import React from "react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { useConvertTransfer } from "../hooks/use-convert-transfer";

interface ConvertTransferDialogProps {
  state: ReturnType<typeof useConvertTransfer>;
}

export const ConvertTransferDialog: React.FC<ConvertTransferDialogProps> = ({ state }) => {
  const { t, formatCurrency } = useI18n();
  const { tx } = state;
  const isExpense = tx?.type === "EXPENSE";

  return (
    <Dialog open={state.isOpen} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md" data-testid="convert-transfer-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4" /> {t("transactions.convert.title")}
          </DialogTitle>
          {tx && (
            <DialogDescription>
              {t(isExpense ? "transactions.convert.descExpense" : "transactions.convert.descIncome")}
            </DialogDescription>
          )}
        </DialogHeader>

        {tx && (
          <form
            id="convert-transfer-form"
            onSubmit={(e) => {
              e.preventDefault();
              void state.submit();
            }}
            className="py-2"
          >
            <FieldGroup className="gap-3.5">
              <p className="text-sm">
                <span className="font-medium">{tx.description}</span>
                <span className="text-muted-foreground">
                  {" · "}
                  {formatCurrency(tx.amount)}
                  {" · "}
                  {tx.wallet_name}
                </span>
              </p>

              <Field className="gap-1">
                <FieldLabel htmlFor="convert-other-wallet" className="text-xs font-medium text-muted-foreground">
                  {t(isExpense ? "transactions.convert.toWallet" : "transactions.convert.fromWallet")}
                </FieldLabel>
                <Select value={state.otherWalletId} onValueChange={(val) => val && state.pickWallet(val)}>
                  <SelectTrigger id="convert-other-wallet" aria-label={t(isExpense ? "transactions.convert.toWallet" : "transactions.convert.fromWallet")}>
                    <SelectValue placeholder={t("transactions.convert.pickWallet")} />
                  </SelectTrigger>
                  <SelectContent>
                    {state.wallets.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {state.matches.length > 0 && (
                <fieldset className="space-y-1.5 rounded-md border p-3" data-testid="convert-matches">
                  <legend className="px-1 text-xs font-medium">{t("transactions.convert.matchTitle")}</legend>
                  <p className="text-xs text-muted-foreground">{t("transactions.convert.matchHint")}</p>
                  {[...state.matches.map((m) => ({ id: m.id, label: t("transactions.convert.matchRow", { description: m.description, date: m.date }) })), { id: "", label: t("transactions.convert.noMerge") }].map((o) => (
                    <label key={o.id || "none"} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="convert-merge"
                        checked={state.mergeId === o.id}
                        onChange={() => state.setMergeId(o.id)}
                      />
                      <span className="truncate">{o.label}</span>
                    </label>
                  ))}
                </fieldset>
              )}

              {!state.merging && (
                <Field className="gap-1">
                  <FieldLabel htmlFor="convert-fee" className="text-xs font-medium text-muted-foreground">
                    {t("transactions.convert.adminFee")}
                  </FieldLabel>
                  <Input
                    id="convert-fee"
                    type="number"
                    min="0"
                    value={state.fee}
                    onChange={(e) => state.setFee(e.target.value)}
                    autoComplete="off"
                  />
                  <p className="text-xs text-muted-foreground">{t("transactions.convert.adminFeeHint")}</p>
                </Field>
              )}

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
              <Button type="submit" data-testid="convert-transfer-submit" disabled={!state.otherWalletId || state.isPending}>
                {state.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                {t(state.merging ? "transactions.convert.submitMerge" : "transactions.convert.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
