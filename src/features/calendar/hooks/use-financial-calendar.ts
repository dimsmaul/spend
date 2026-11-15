import { useState, useMemo, useEffect } from "react";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import {
  getCalendarMonthGrid,
  calculateDailySpending,
  groupTransactionsByDate,
  getDayTransactionSummary,
  calculateMonthlySummary,
  filterTransactionsByCategories,
  getDistinctCategories,
  getMonthNames,
  getWeekdayHeaders,
  type DayTransactionSummary,
} from "./calendar-utils";

export interface UseFinancialCalendarOptions {
  transactions: Transaction[];
  initialYear?: number;
  initialMonth?: number; // 1-12
  onDateClick?: (dateStr: string, summary?: DayTransactionSummary) => void;
}

export function useFinancialCalendar({
  transactions,
  initialYear,
  initialMonth,
  onDateClick,
}: UseFinancialCalendarOptions) {
  const { t } = useI18n();
  const monthNames = getMonthNames(t);
  const weekdayHeaders = getWeekdayHeaders(t);
  const [today] = useState(() => new Date());
  const [year, setYear] = useState<number>(initialYear ?? today.getFullYear());
  const [month, setMonth] = useState<number>(initialMonth ?? today.getMonth() + 1);

  const todayStr = useMemo(() => {
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
  }, [today]);

  const [selectedDate, setSelectedDate] = useState<string | null>(todayStr);
  const [focusedTransactionId, setFocusedTransactionId] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState<boolean>(false);

  // Distinct categories with counts and colors
  const distinctCategories = useMemo(() => {
    return getDistinctCategories(transactions);
  }, [transactions]);

  // Category filter state
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(() => {
    return new Set(distinctCategories.map((c) => c.category));
  });
  const [isFilterCustomized, setIsFilterCustomized] = useState<boolean>(false);

  // Synchronize category filters when transactions change, unless user has customized
  useEffect(() => {
    if (!isFilterCustomized && distinctCategories.length > 0) {
      setSelectedCategories(new Set(distinctCategories.map((c) => c.category)));
    }
  }, [distinctCategories, isFilterCustomized]);

  const handleCategoryToggle = (category: string) => {
    setIsFilterCustomized(true);
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const handleSelectAllCategories = () => {
    setIsFilterCustomized(true);
    setSelectedCategories(new Set(distinctCategories.map((c) => c.category)));
  };

  const handleClearAllCategories = () => {
    setIsFilterCustomized(true);
    setSelectedCategories(new Set());
  };

  // Filtered transactions based on active categories
  const filteredTransactions = useMemo(() => {
    if (!isFilterCustomized) {
      return transactions;
    }
    return filterTransactionsByCategories(transactions, selectedCategories);
  }, [transactions, selectedCategories, isFilterCustomized]);

  // Month grid cells (35 or 42 cells)
  const gridCells = useMemo(() => {
    return getCalendarMonthGrid(year, month);
  }, [year, month]);

  // Aggregated daily expenses map (only EXPENSE transactions, filtered)
  const dailySpendingMap = useMemo(() => {
    return calculateDailySpending(filteredTransactions);
  }, [filteredTransactions]);

  // Grouped transactions by date (filtered)
  const groupedTransactionsMap = useMemo(() => {
    return groupTransactionsByDate(filteredTransactions);
  }, [filteredTransactions]);

  // Monthly summary metrics (Total Spending, Active Days, Daily Average, Total Income)
  const monthlySummary = useMemo(() => {
    return calculateMonthlySummary(filteredTransactions, year, month);
  }, [filteredTransactions, year, month]);

  // Selected date transaction summary
  const selectedSummary = useMemo(() => {
    if (!selectedDate) return undefined;
    return getDayTransactionSummary(selectedDate, filteredTransactions);
  }, [selectedDate, filteredTransactions]);

  const handlePrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((prev) => prev - 1);
    } else {
      setMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((prev) => prev + 1);
    } else {
      setMonth((prev) => prev + 1);
    }
  };

  const handleTodayReset = () => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const curTodayStr = `${curYear}-${String(curMonth).padStart(2, "0")}-${String(now.getDate()).padStart(
      2,
      "0"
    )}`;
    setYear(curYear);
    setMonth(curMonth);
    setSelectedDate(curTodayStr);
  };

  const handleCellClick = (dateString: string) => {
    setSelectedDate(dateString);
    setFocusedTransactionId(null);
    const summary = getDayTransactionSummary(dateString, filteredTransactions);
    if (onDateClick) {
      onDateClick(dateString, summary);
    }
    setIsDialogOpen(true);
  };

  const handlePillClick = (dateString: string, tx: Transaction, _e: React.MouseEvent) => {
    setSelectedDate(dateString);
    setFocusedTransactionId(tx.id);
    const summary = getDayTransactionSummary(dateString, filteredTransactions);
    if (onDateClick) {
      onDateClick(dateString, summary);
    }
    setIsDialogOpen(true);
  };

  const handleSidebarDateSelect = (dStr: string) => {
    setSelectedDate(dStr);
    const parts = dStr.split("-").map(Number);
    if (parts.length >= 2) {
      if (parts[0] !== year || parts[1] !== month) {
        setYear(parts[0]);
        setMonth(parts[1]);
      }
    }
  };

  const handleSidebarMonthChange = (y: number, m: number) => {
    setYear(y);
    setMonth(m);
  };

  return {
    t,
    year,
    month,
    setYear,
    setMonth,
    monthNames,
    weekdayHeaders,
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
  };
}
