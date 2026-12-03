import React from "react";
import { Controller } from "react-hook-form";
import { Upload, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import type { useCsvImportForm } from "../hooks/use-csv-import-form";

interface CsvImportDialogProps {
  state: ReturnType<typeof useCsvImportForm>;
}

export const CsvImportDialog: React.FC<CsvImportDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("inbox.csvTitle")}</DialogTitle>
        </DialogHeader>

        <form id="csv-import-form" onSubmit={form.handleSubmit(onSubmit)}>
          <Input
            type="file"
            accept=".csv,.txt,.pdf"
            ref={state.fileInputRef}
            onChange={state.handleFileUpload}
            className="hidden"
          />

          <FieldGroup className="gap-4 py-2">
            <Controller
              name="bank"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="csv-import-bank">{t("inbox.csvPickBank")}</FieldLabel>
                  <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
                    <SelectTrigger id="csv-import-bank">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bca">BCA (e-Statement PDF / CSV)</SelectItem>
                      <SelectItem value="mandiri">Bank Mandiri (Livin' CSV)</SelectItem>
                      <SelectItem value="bri">BRI (BRImo CSV)</SelectItem>
                      <SelectItem value="bni">BNI (wondr by BNI CSV)</SelectItem>
                      <SelectItem value="jago">Bank Jago CSV</SelectItem>
                      <SelectItem value="gopay">{t("inbox.bankGopay")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            <Controller
              name="walletId"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="csv-import-wallet">{t("inbox.pickWallet")}</FieldLabel>
                  <Select value={field.value || null} onValueChange={(val) => val && field.onChange(val)}>
                    <SelectTrigger id="csv-import-wallet">
                      <SelectValue placeholder={t("inbox.pickWallet")}>
                        {(id: string | null) => state.wallets.find((w) => w.id === id)?.name ?? t("inbox.pickWallet")}
                      </SelectValue>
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
              )}
            />

            {state.pdfResult && (
              <p role="status" className={state.pdfResult.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
                {state.pdfResult.message}
              </p>
            )}

            <Button
              type="submit"
              variant="outline"
              disabled={state.isPending}
              className="h-auto w-full flex-col whitespace-normal border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors gap-2"
            >
              <div className="flex h-10 w-10 mx-auto items-center justify-center rounded-full bg-muted">
                {state.isPending ? (
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                ) : (
                  <Upload className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">{t("inbox.dropTitle")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("inbox.dropDesc")}
                </p>
              </div>
            </Button>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
