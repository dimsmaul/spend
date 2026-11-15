import React from "react";
import { CalendarDays, List } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n/useI18n";
import type { TransactionViewMode } from "../types";

interface TransactionViewSwitchProps {
  viewMode: TransactionViewMode;
  onViewModeChange: (mode: TransactionViewMode) => void;
}

/** List / Calendar switch. */
export const TransactionViewSwitch: React.FC<TransactionViewSwitchProps> = ({ viewMode, onViewModeChange }) => {
  const { t } = useI18n();
  return (
    <ToggleGroup
      value={[viewMode]}
      onValueChange={(v) => v[0] && onViewModeChange(v[0] as TransactionViewMode)}
      spacing={1}
      className="rounded-full border border-white/30 bg-white/20 p-0.5 backdrop-blur"
    >
      <ToggleGroupItem value="list" size="sm" className="h-7 text-xs gap-1.5" aria-label={t("transactions.listViewAria")}>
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
  );
};
