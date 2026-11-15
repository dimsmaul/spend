import React, { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { INDONESIAN_INSTITUTIONS } from "@/constants/banks";
import { useI18n } from "@/i18n";
import type { Wallet } from "@/types";
import { useCreateInboxItem } from "../query/queries";
import { csvImportSchema, type CsvImportValues } from "../validation/inbox-schemas";

export function useCsvImportForm(wallets: Wallet[], run: (fn: () => Promise<unknown>) => Promise<void>) {
  const { t } = useI18n();
  const createInboxMutation = useCreateInboxItem();

  const [isOpen, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<CsvImportValues>({
    resolver: zodResolver(csvImportSchema),
    defaultValues: { bank: "bca" },
  });

  const open = () => setOpen(true);

  // Enter / submit opens the file chooser
  const onSubmit = () => {
    fileInputRef.current?.click();
  };

  // CSV Import Parser for Indonesian Bank Statements
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const selectedBank = form.getValues("bank");

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const lines = text.split("\n").filter((l) => l.trim().length > 0);

      const inst = INDONESIAN_INSTITUTIONS.find((i) => i.code === selectedBank);
      const bankName = inst?.name || "Bank";
      const targetWallet = wallets.find((w) => w.name.toLowerCase().includes(selectedBank)) || wallets[0];

      await run(async () => {
        for (let idx = 0; idx < Math.min(lines.length - 1, 5); idx++) {
          const line = lines[idx + 1];
          const parts = line.split(/[;,]/);
          if (parts.length >= 2) {
            const desc = parts[1]?.trim().replace(/"/g, "") || t("inbox.defaultDesc", { bank: bankName, n: idx + 1 });
            const num = parseInt(parts[2]?.trim().replace(/[^0-9]/g, "") || "", 10);
            if (!num) continue; // no readable amount: never invent one

            await createInboxMutation.mutateAsync({
              source: "BANK_CSV",
              description: desc,
              amount: num,
              category: "Belanja",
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
    isPending: createInboxMutation.isPending || form.formState.isSubmitting,
  };
}
