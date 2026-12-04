import React, { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { INDONESIAN_INSTITUTIONS } from "@/constants/banks";
import { categoryFor, createMatcher, fetchCategoryRulesOrEmpty } from "@/features/categories";
import { useI18n } from "@/i18n";
import type { Wallet } from "@/types";
import { parseBcaStatement } from "../import/bca-statement";
import { readPdfText } from "../import/pdf-text";
import { useCreateInboxItem, useImportStatement } from "../query/queries";
import { csvImportSchema, type CsvImportValues } from "../validation/inbox-schemas";
import { parseAmount } from "@/features/currency/money";

export function useCsvImportForm(wallets: Wallet[], run: (fn: () => Promise<unknown>) => Promise<void>) {
  const { t } = useI18n();
  const createInboxMutation = useCreateInboxItem();
  const importMutation = useImportStatement();
  /** What the last PDF import did, or why it failed: shown in the dialog, which covers the page. */
  const [pdfResult, setPdfResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [isOpen, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<CsvImportValues>({
    resolver: zodResolver(csvImportSchema),
    defaultValues: { bank: "bca", walletId: "" },
  });

  const open = () => {
    const bank = form.getValues("bank");
    form.setValue("walletId", wallets.find((w) => w.name.toLowerCase().includes(bank))?.id ?? "");
    setPdfResult(null);
    setOpen(true);
  };

  // BCA e-Statement PDF: read on the device, checked against its own balances, then imported as drafts.
  const importPdf = async (file: File) => {
    const { bank, walletId } = form.getValues();
    setPdfResult(null);
    if (bank !== "bca") return setPdfResult({ ok: false, message: t("inbox.pdfErrors.bcaOnly") });
    // Never guess the wallet: a month of rows in the wrong one is hard to undo.
    if (!walletId) return setPdfResult({ ok: false, message: t("inbox.pdfErrors.pickWallet") });
    // A BCA statement is in rupiah; in a wallet of another currency every amount would be wrong.
    const currency = wallets.find((w) => w.id === walletId)?.currency;
    if (currency && currency !== "IDR") return setPdfResult({ ok: false, message: t("inbox.pdfErrors.rupiahWallet") });
    await run(async () => {
      try {
        const statement = parseBcaStatement(await readPdfText(file));
        const { added, skipped } = await importMutation.mutateAsync({ statement, walletId });
        setPdfResult({ ok: true, message: t("inbox.pdfImported", { added, skipped }) });
      } catch (err) {
        const key = err instanceof Error && err.message.startsWith("inbox.") ? err.message : "common.somethingWrong";
        setPdfResult({ ok: false, message: t(key) });
      }
    });
  };

  // Enter / submit opens the file chooser
  const onSubmit = () => {
    fileInputRef.current?.click();
  };

  // CSV Import Parser for Indonesian Bank Statements
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again still triggers a change
    if (!file) return;
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      void importPdf(file);
      return;
    }
    const selectedBank = form.getValues("bank");

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const lines = text.split("\n").filter((l) => l.trim().length > 0);

      const inst = INDONESIAN_INSTITUTIONS.find((i) => i.code === selectedBank);
      const bankName = inst?.name || "Bank";
      const targetWallet =
        wallets.find((w) => w.id === form.getValues("walletId")) ||
        wallets.find((w) => w.name.toLowerCase().includes(selectedBank)) ||
        wallets[0];

      await run(async () => {
        const matcher = createMatcher(await fetchCategoryRulesOrEmpty());
        for (let idx = 0; idx < Math.min(lines.length - 1, 5); idx++) {
          const line = lines[idx + 1];
          const parts = line.split(/[;,]/);
          if (parts.length >= 2) {
            const desc = parts[1]?.trim().replace(/"/g, "") || t("inbox.defaultDesc", { bank: bankName, n: idx + 1 });
            const num = parseAmount(parts[2] ?? "");
            if (!num) continue; // no readable amount: never invent one

            await createInboxMutation.mutateAsync({
              source: "BANK_CSV",
              description: desc,
              amount: num,
              category: categoryFor(matcher, desc) ?? "Belanja",
              wallet_id: targetWallet?.id,
              date: new Date().toISOString().split("T")[0],
            });
          }
        }
      });
      setOpen(false);
    };
    reader.readAsText(file);
  };

  return {
    form,
    onSubmit,
    isOpen,
    setOpen,
    open,
fileInputRef,
    handleFileUpload,
    pdfResult,
    wallets,
    isPending: createInboxMutation.isPending || importMutation.isPending || form.formState.isSubmitting,
  };
}
