import React from "react";
import { CalendarDays, List } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n/useI18n";
import type { TransactionFilter, TransactionViewMode } from "../types";

interface TransactionToolbarProps {
  viewMode: TransactionViewMode;
  onViewModeChange: (mode: TransactionViewMode) => void;
  filter: TransactionFilter;
  onFilterChange: (filter: TransactionFilter) => void;
}

export const TransactionToolbar: React.FC<TransactionToolbarProps> = ({
  viewMode,
  onViewModeChange,
  filter,
  onFilterChange,
}) => {
  const { t } = useI18n();
  const filters: { value: TransactionFilter; label: string }[] = [
    { value: "ALL", label: t("common.all") },
    { value: "EXPENSE", label: t("common.expense") },
    { value: "INCOME", label: t("common.income") },
  ];

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

      {/* View Switcher Toggle */}
      <ToggleGroup
        value={[viewMode]}
        onValueChange={(v) => v[0] && onViewModeChange(v[0] as TransactionViewMode)}
        spacing={1}
        className="rounded-full border border-white/30 bg-white/20 p-0.5 backdrop-blur self-start sm:self-auto"
      >
        <ToggleGroupItem
          value="list"
          size="sm"
          className="h-7 text-xs gap-1.5"
          aria-label={t("transactions.listViewAria")}
        >
          <List className="h-3.5 w-3.5" />
          <span>{t("transactions.listLabel")}</span>
        </ToggleGroupItem>
        <ToggleGroupItem
          value="calendar"
          size="sm"
          className="h-7 text-xs gap-1.5"
          aria-label={t("transactions.calendarViewAria")}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          <span>{t("transactions.calendarLabel")}</span>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
};
