import React from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import { useCategories } from "@/features/categories";
import { STANDARD_CATEGORIES } from "../receipt";

interface CategoryWalletRowProps {
  form: UseFormReturn<any>;
  wallets: Wallet[];
  walletId: string;
  onWalletChange: (walletId: string) => void;
  categoryAriaLabel?: string;
  walletAriaLabel: string;
}

const labelClass = "text-xs font-medium text-muted-foreground";

/** Category + wallet selects shared by the manual, edit and scan forms. */
export const CategoryWalletRow: React.FC<CategoryWalletRowProps> = ({
  form,
  wallets,
  walletId,
  onWalletChange,
  categoryAriaLabel,
  walletAriaLabel,
}) => {
  const { t } = useI18n();
  const { data: stored = [] } = useCategories();
  const current: string = form.watch("category");
  // the categories table is the source; the built-in list only covers an empty/unreachable table
  const names: string[] = stored.length > 0 ? stored.map((c) => c.name) : [...STANDARD_CATEGORIES];
  const options = current && !names.includes(current) ? [current, ...names] : names;

  return (
    <div className="grid grid-cols-2 gap-3">
      <Controller
        name="category"
        control={form.control}
        render={({ field }) => (
          <Field className="gap-1">
            <FieldLabel className={labelClass}>{t("common.category")}</FieldLabel>
            <Select value={field.value} onValueChange={(val) => val && field.onChange(val)}>
              <SelectTrigger aria-label={categoryAriaLabel}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      />
      <Field className="gap-1">
        <FieldLabel className={labelClass}>{t("transactions.walletSource")}</FieldLabel>
        <Select value={walletId} onValueChange={(val) => val && onWalletChange(val)}>
          <SelectTrigger aria-label={walletAriaLabel}>
            <SelectValue placeholder={t("transactions.pickWallet")} />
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
    </div>
  );
};
