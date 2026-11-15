import React from "react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { CalendarHeader } from "./calendar-header";
import { CalendarSidebar } from "./calendar-sidebar";
import { CalendarDateCell } from "./calendar-date-cell";
import { DayBreakdownDialog } from "./day-breakdown-dialog";
import type { DayTransactionSummary } from "../hooks/calendar-utils";
import { useFinancialCalendar } from "../hooks/use-financial-calendar";
import type { Transaction } from "@/types";
import { cn } from "@/lib/utils";

export interface FinancialCalendarProps {
  transactions?: Transaction[];
  initialYear?: number;
  initialMonth?: number; // 1-12
  onDateClick?: (dateStr: string, summary?: DayTransactionSummary) => void;
  className?: string;
}

export const FinancialCalendar: React.FC<FinancialCalendarProps> = ({
  transactions = [],
  initialYear,
  initialMonth,
  onDateClick,
  className,
}) => {
  const {
    t,
    year,
    month,
    setYear,
    setMonth,
    monthNames: INDONESIAN_MONTHS,
    weekdayHeaders: WEEKDAY_HEADERS,
    selectedDate,
    focusedTransactionId,
    isDialogOpen,
    setIsDialogOpen,
    distinctCategories,
    selectedCategories,
    isFilterCustomized,
    gridCells,
    dailySpendingMap,
    groupedTransactionsMap,
    monthlySummary,
    selectedSummary,
    handleCategoryToggle,
    handleSelectAllCategories,
    handleClearAllCategories,
    handlePrevMonth,
    handleNextMonth,
    handleTodayReset,
    handleCellClick,
    handlePillClick,
    handleSidebarDateSelect,
    handleSidebarMonthChange,
  } = useFinancialCalendar({ transactions, initialYear, initialMonth, onDateClick });

  return (
    <Card className={cn("w-full py-(--card-spacing) border-border/70 shadow-xs", className)}>
      <CardHeader className="space-y-4 pb-0">
        {/* Top Header: Left-side controls only (Today, <, >, Month Year title); right side omitted */}
        <CalendarHeader
          year={year}
          month={month}
          onMonthSelect={(m) => setMonth(m)}
          onYearSelect={(y) => setYear(y)}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onTodayReset={handleTodayReset}
        />
      </CardHeader>

      <CardContent className="space-y-4 px-(--card-spacing)">
        {/* Two-column Layout: Window Kiri (Sidebar) + Main Calendar */}
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] xl:grid-cols-[300px_1fr] gap-4 sm:gap-6 items-stretch">
          {/* Window Kiri: CalendarSidebar (Mini-calendar, Filter Kategori, Statistik Bulanan) */}
          <div className="hidden space-y-4 lg:block">
            <CalendarSidebar
              year={year}
              month={month}
              selectedDate={selectedDate}
              transactions={transactions}
              distinctCategories={distinctCategories}
              selectedCategories={selectedCategories}
              onCategoryToggle={handleCategoryToggle}
              onSelectAllCategories={handleSelectAllCategories}
              onClearAllCategories={handleClearAllCategories}
              onDateSelect={handleSidebarDateSelect}
              onMonthChange={handleSidebarMonthChange}
              monthlySummary={monthlySummary}
            />
          </div>

          {/* Main Calendar Grid */}
          <div className="flex flex-col gap-4 min-w-0">
            <div
              role="grid"
              aria-label={t("calendar.gridLabel", { period: `${INDONESIAN_MONTHS[month - 1]} ${year}` })}
              className="w-full rounded-xl border border-border/70 bg-card overflow-hidden shadow-xs flex flex-col flex-1"
              style={{
                "--event-height": "24px",
                "--event-gap": "4px",
              } as React.CSSProperties}
            >
              {/* Weekday Row */}
              <div
                role="row"
                className="grid grid-cols-7 border-b border-border/70 bg-transparent text-muted-foreground py-2 text-center text-xs sm:text-sm font-normal"
              >
                {WEEKDAY_HEADERS.map((dayLabel) => (
                  <div
                    key={dayLabel}
                    role="columnheader"
                    className="truncate px-1"
                  >
                    {dayLabel}
                  </div>
                ))}
              </div>

              {/* Seamless Continuous Date Grid */}
              {/* auto-rows-fr + flex-1: the weeks share the full height, so no empty band under the last row */}
              <div className="grid flex-1 grid-cols-7 auto-rows-fr [&>*:nth-last-child(-n+7)]:border-b-0">
                {gridCells.map((cell) => (
                  <CalendarDateCell
                    key={cell.dateString}
                    cell={cell}
                    daySpending={dailySpendingMap.get(cell.dateString) || 0}
                    transactions={groupedTransactionsMap.get(cell.dateString) || []}
                    isSelected={selectedDate === cell.dateString}
                    onClick={handleCellClick}
                    onPillClick={handlePillClick}
                  />
                ))}
              </div>
            </div>

            {/* Subtle banner when all categories are filtered out */}
            {isFilterCustomized && selectedCategories.size === 0 && (
              <div className="p-3 rounded-lg border border-dashed text-center text-xs text-muted-foreground bg-muted/20">
                {t("calendar.allFilteredOut")}
              </div>
            )}
          </div>
        </div>

        {/* Day Breakdown Dialog */}
        <DayBreakdownDialog
          open={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          dateString={selectedDate}
          summary={selectedSummary}
          focusedTransactionId={focusedTransactionId}
        />
      </CardContent>
    </Card>
  );
};

export default FinancialCalendar;
