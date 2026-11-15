import React from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n/useI18n";
import type { TransactionFilter, TransactionViewMode } from "../types";

interface TransactionToolbarProps {
  viewMode: TransactionViewMode;
  filter: TransactionFilter;
  onFilterChange: (filter: TransactionFilter) => void;
}

/** Expense / income filter of the list (the List / Calendar switch lives in the page header). */
export const TransactionToolbar: React.FC<TransactionToolbarProps> = ({ viewMode, filter, onFilterChange }) => {
  const { t } = useI18n();
  const filters: { value: TransactionFilter; label: string }[] = [
    { value: "ALL", label: t("common.all") },
    { value: "EXPENSE", label: t("common.expense") },
    { value: "INCOME", label: t("common.income") },
  ];

  return (
    <div className="flex items-center">
      {viewMode === "list" ? (
        <ToggleGroup
          value={[filter]}
          onValueChange={(v) => v[0] && onFilterChange(v[0] as TransactionFilter)}
          spacing={1}
        >
          {filters.map((f) => (
            <ToggleGroupItem key={f.value} value={f.value} size="sm" className="text-xs">
              {f.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : (
        <div className="text-xs text-muted-foreground font-medium py-1">{t("transactions.calendarTitle")}</div>
      )}
    </div>
  );
};
