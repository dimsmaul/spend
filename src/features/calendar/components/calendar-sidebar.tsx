import React from "react";
import { useCalendarSidebar } from "../hooks/use-calendar-sidebar";
import type { DistinctCategory, MonthlyCalendarSummary } from "../hooks/calendar-utils";
import type { Transaction } from "@/types";
import { cn } from "@/lib/utils";
import { CalendarMiniCalendar } from "./calendar-mini-calendar";
import { CalendarStats } from "./calendar-stats";
import { CalendarCategoryFilter } from "./calendar-category-filter";

export interface CalendarSidebarProps {
  year: number;
  month: number;
  selectedDate: string | null;
  transactions: Transaction[];
  distinctCategories: DistinctCategory[];
  selectedCategories: Set<string>;
  onCategoryToggle: (category: string) => void;
  onSelectAllCategories: () => void;
  onClearAllCategories: () => void;
  onDateSelect: (dateStr: string) => void;
  onMonthChange?: (year: number, month: number) => void;
  monthlySummary: MonthlyCalendarSummary;
  className?: string;
}

export const CalendarSidebar: React.FC<CalendarSidebarProps> = ({
  year,
  month,
  selectedDate,
  transactions = [],
  distinctCategories = [],
  selectedCategories,
  onCategoryToggle,
  onSelectAllCategories,
  onClearAllCategories,
  onDateSelect,
  onMonthChange,
  monthlySummary,
  className,
}) => {
  const { t, miniWeekdays, miniCells, datesWithTx, miniMonthTitle, handleMiniPrev, handleMiniNext } =
    useCalendarSidebar({ year, month, transactions, onMonthChange });

  return (
    <div className={cn("w-full space-y-4", className)}>
      <div className="space-y-4">
        <CalendarMiniCalendar
          label={t("calendar.miniCalendar")}
          title={miniMonthTitle}
          prevLabel={t("calendar.prevMonthMini")}
          nextLabel={t("calendar.nextMonthMini")}
          weekdays={miniWeekdays}
          cells={miniCells}
          datesWithTx={datesWithTx}
          selectedDate={selectedDate}
          onPrev={handleMiniPrev}
          onNext={handleMiniNext}
          onDateSelect={onDateSelect}
        />
        <CalendarStats summary={monthlySummary} />
        <CalendarCategoryFilter
          distinctCategories={distinctCategories}
          selectedCategories={selectedCategories}
          onCategoryToggle={onCategoryToggle}
          onSelectAllCategories={onSelectAllCategories}
          onClearAllCategories={onClearAllCategories}
        />
      </div>
    </div>
  );
};
