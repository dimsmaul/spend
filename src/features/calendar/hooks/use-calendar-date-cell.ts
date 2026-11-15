import React from "react";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import { formatCompactAmount, type CalendarCell } from "./calendar-utils";

export interface UseCalendarDateCellOptions {
  cell: CalendarCell;
  daySpending: number;
  transactions: Transaction[];
  maxVisiblePills: number;
  onClick: (dateString: string) => void;
  onPillClick?: (dateString: string, tx: Transaction, e: React.MouseEvent) => void;
}

export function useCalendarDateCell({
  cell,
  daySpending,
  transactions,
  maxVisiblePills,
  onClick,
  onPillClick,
}: UseCalendarDateCellOptions) {
  const { t, formatCurrency } = useI18n();
  const formatCompact = (n: number) => formatCompactAmount(n, t);
  const monthName = t(`calendar.month${cell.date.getMonth() + 1}`);
  const hasSpending = daySpending > 0;
  const visibleTransactions = transactions.slice(0, maxVisiblePills);
  const overflowCount = transactions.length - maxVisiblePills;
  const hasOverflow = overflowCount > 0;

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick(cell.dateString);
    }
  };

  const handlePillClick = (tx: Transaction, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onPillClick) {
      onPillClick(cell.dateString, tx, e);
    } else {
      onClick(cell.dateString);
    }
  };

  const handlePillKeyDown = (tx: Transaction, e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (onPillClick) {
        onPillClick(cell.dateString, tx, e as any);
      } else {
        onClick(cell.dateString);
      }
    }
  };

  const handleOverflowClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClick(cell.dateString);
  };

  const handleOverflowKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      onClick(cell.dateString);
    }
  };

  return {
    t,
    formatCurrency,
    formatCompact,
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
  };
}
