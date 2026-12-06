import React from "react";
import { getCategoryColorTheme, type CalendarCell } from "../hooks/calendar-utils";
import { useCalendarDateCell } from "../hooks/use-calendar-date-cell";
import type { Transaction } from "@/types";
import { cn } from "@/lib/utils";
import { baseAmount } from "@/features/currency/money";

export interface CalendarDateCellProps {
  cell: CalendarCell;
  daySpending: number;
  transactions: Transaction[];
  isSelected: boolean;
  onClick: (dateString: string) => void;
  onPillClick?: (dateString: string, tx: Transaction, e: React.MouseEvent) => void;
  maxVisiblePills?: number;
}

export const CalendarDateCell: React.FC<CalendarDateCellProps> = ({
  cell,
  daySpending,
  transactions = [],
  isSelected,
  onClick,
  onPillClick,
  maxVisiblePills = 2,
}) => {
  const {
    t,
    formatCurrency: formatFullIDR,
    formatCompact: formatCompactIDR,
    monthName,
    hasSpending,
    visibleTransactions,
    overflowCount,
    hasOverflow,
    handleCellKeyDown,
    handlePillClick,
    handlePillKeyDown,
    handleOverflowClick,
    handleOverflowKeyDown,
  } = useCalendarDateCell({ cell, daySpending, transactions, maxVisiblePills, onClick, onPillClick });

  return (
    <div
      role="gridcell"
      tabIndex={0}
      data-date={cell.dateString}
      data-current-month={cell.isCurrentMonth}
      aria-selected={isSelected}
      aria-label={`${cell.dayNumber} ${monthName} ${cell.date.getFullYear()}${
        hasSpending ? `, ${t("calendar.totalExpenseLower")} ${formatFullIDR(daySpending)}` : ""
      }`}
      onClick={() => onClick(cell.dateString)}
      onKeyDown={handleCellKeyDown}
      className={cn(
        "group relative flex flex-col justify-between text-left transition-colors outline-none p-1.5 sm:p-2 cursor-pointer select-none",
        "border-r border-b border-border/70",
        "[&:nth-child(7n)]:border-r-0",
        "[&:nth-last-child(-n+7)]:border-b-0",
        "min-h-[58px] sm:min-h-[88px] md:min-h-[96px] lg:min-h-[110px]",
        "focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset",
        cell.isCurrentMonth
          ? "bg-card text-card-foreground hover:bg-muted/30"
          : "bg-muted/10 text-muted-foreground/40 hover:bg-muted/20",
        isSelected && "bg-accent/40 ring-1 ring-ring/50 ring-inset"
      )}
    >
      {/* Top row: day number (left) & daily spending badge (right) */}
      <div className="flex items-center justify-between w-full">
        {cell.isToday ? (
          <span className="inline-flex items-center justify-center text-xs sm:text-sm font-semibold rounded-full h-6 w-6 shrink-0 bg-primary text-primary-foreground shadow-2xs">
            {cell.dayNumber}
          </span>
        ) : (
          <span
            className={cn(
              "text-xs sm:text-sm pl-1 font-medium",
              cell.isCurrentMonth
                ? "text-foreground"
                : "text-muted-foreground/40 font-normal"
            )}
          >
            {cell.dayNumber}
          </span>
        )}

        {/* Daily spending badge */}
        {hasSpending ? (
          <div
            data-slot="spending-badge"
            className="inline-flex items-center text-[10px] sm:text-xs font-mono font-medium text-destructive/90 bg-destructive/10 px-1.5 py-0.5 rounded tracking-tight"
            title={`${t("calendar.totalSpending")}: ${formatFullIDR(daySpending)}`}
          >
            <span className="sm:hidden">{formatCompactIDR(daySpending)}</span>
            <span className="hidden sm:inline">{formatCompactIDR(daySpending)}</span>
          </div>
        ) : null}
      </div>

      {/* Middle row: Event Pills */}
      <div className="flex-1 w-full flex flex-col gap-1 my-1 overflow-hidden min-h-[24px]">
        {visibleTransactions.map((tx) => {
          const colorTheme = getCategoryColorTheme(tx.category);
          const isIncome = tx.type === "INCOME";
          const compactAmt = formatCompactIDR(baseAmount(tx));

          return (
            <div
              key={tx.id}
              data-slot="event-pill"
              role="button"
              tabIndex={0}
              aria-label={`${tx.category}: ${tx.description || tx.category}, ${formatFullIDR(baseAmount(tx))}`}
              onClick={(e) => handlePillClick(tx, e)}
              onKeyDown={(e) => handlePillKeyDown(tx, e)}
              className={cn(
                "w-full flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-medium border transition-colors truncate cursor-pointer select-none",
                isIncome
                  ? "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-500/30 hover:bg-emerald-500/25"
                  : cn(colorTheme.bg, colorTheme.text, colorTheme.border, "hover:opacity-90")
              )}
              title={`${tx.description || tx.category}: ${isIncome ? "+" : ""}${formatFullIDR(baseAmount(tx))}`}
            >
              <span
                data-slot="category-dot"
                className={cn("size-1.5 sm:size-2 rounded-full shrink-0", colorTheme.dot)}
              />
              <span className="truncate max-w-[80px] sm:max-w-[120px] md:max-w-full leading-tight">
                {tx.description || tx.category} • {isIncome ? "+" : ""}{compactAmt}
              </span>
            </div>
          );
        })}

        {/* Overflow Badge */}
        {hasOverflow && (
          <div
            data-slot="event-overflow"
            role="button"
            tabIndex={0}
            aria-label={t("calendar.moreTransactions", { count: overflowCount })}
            onClick={handleOverflowClick}
            onKeyDown={handleOverflowKeyDown}
            className="text-[9px] sm:text-[10px] font-medium text-muted-foreground hover:text-foreground px-1 py-0.5 rounded transition-colors cursor-pointer text-left"
          >
            +{overflowCount} {t("calendar.others")}
          </div>
        )}
      </div>

      {/* Empty space filler for bottom alignment */}
      <div className="w-full" />
    </div>
  );
};

export default CalendarDateCell;
