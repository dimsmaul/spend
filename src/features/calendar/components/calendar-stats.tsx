import React from "react";
import { TrendingDown, TrendingUp, CalendarCheck2, Calculator } from "lucide-react";
import { useI18n } from "@/i18n";
import type { MonthlyCalendarSummary } from "../hooks/calendar-utils";

export interface CalendarStatsProps {
  summary: MonthlyCalendarSummary;
}

export const CalendarStats: React.FC<CalendarStatsProps> = ({ summary }) => {
  const { t, formatCurrency: formatFullIDR } = useI18n();
  return (
    <div
      data-slot="quick-statistics"
      className="rounded-lg border bg-muted/30 p-3 space-y-2.5"
    >
      <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
        <Calculator className="h-3.5 w-3.5 text-primary" />
        <span>{t("calendar.financialStats")}</span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-left">
        {/* Total Pengeluaran */}
        <div className="p-2 rounded bg-card/80 border space-y-0.5">
          <div className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <TrendingDown className="h-3 w-3 text-destructive" />
            <span>{t("calendar.totalSpending")}</span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-destructive truncate">
            {formatFullIDR(summary.totalSpending)}
          </div>
        </div>

        {/* Total Pemasukan */}
        <div className="p-2 rounded bg-card/80 border space-y-0.5">
          <div className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <TrendingUp className="h-3 w-3 text-emerald-600" />
            <span>{t("calendar.totalIncome")}</span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-emerald-600 truncate">
            {formatFullIDR(summary.totalIncome)}
          </div>
        </div>

        {/* Hari Aktif Belanja */}
        <div className="p-2 rounded bg-card/80 border space-y-0.5">
          <div className="text-[11px] text-muted-foreground font-medium flex items-center gap-1">
            <CalendarCheck2 className="h-3 w-3 text-primary" />
            <span>{t("calendar.activeSpendingDays")}</span>
          </div>
          <div className="text-xs sm:text-sm font-bold text-foreground">
            {summary.activeDays} {t("calendar.daysUnit")}
          </div>
        </div>

        {/* Rata-rata Harian */}
        <div className="p-2 rounded bg-card/80 border space-y-0.5">
          <div className="text-[11px] text-muted-foreground font-medium">
            {t("calendar.averageDaily")}
          </div>
          <div className="text-xs sm:text-sm font-bold text-foreground truncate">
            {formatFullIDR(summary.averageDaily)}
          </div>
        </div>
      </div>
    </div>
  );
};
