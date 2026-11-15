import { useState, useEffect, useMemo } from "react";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import { getCalendarMonthGrid, getMonthNames } from "./calendar-utils";

export interface UseCalendarSidebarOptions {
  year: number;
  month: number;
  transactions: Transaction[];
  onMonthChange?: (year: number, month: number) => void;
}

export function useCalendarSidebar({ year, month, transactions, onMonthChange }: UseCalendarSidebarOptions) {
  const { t, formatCurrency } = useI18n();
  const monthNames = getMonthNames(t);
  const miniWeekdays = Array.from({ length: 7 }, (_, i) => t(`calendar.wdMini${i}`));
  // Mini calendar month & year state (initialized to main calendar period, synced on change)
  const [miniYear, setMiniYear] = useState<number>(year);
  const [miniMonth, setMiniMonth] = useState<number>(month);

  useEffect(() => {
    setMiniYear(year);
    setMiniMonth(month);
  }, [year, month]);

  // Set of dates with transactions for mini calendar indicator dots
  const datesWithTx = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (tx.date) {
        set.add(tx.date.split("T")[0]);
      }
    }
    return set;
  }, [transactions]);

  // Mini calendar cells
  const miniCells = useMemo(() => {
    return getCalendarMonthGrid(miniYear, miniMonth);
  }, [miniYear, miniMonth]);

  const handleMiniPrev = () => {
    let nextY = miniYear;
    let nextM = miniMonth;
    if (miniMonth === 1) {
      nextM = 12;
      nextY = miniYear - 1;
    } else {
      nextM = miniMonth - 1;
    }
    setMiniYear(nextY);
    setMiniMonth(nextM);
    if (onMonthChange) {
      onMonthChange(nextY, nextM);
    }
  };

  const handleMiniNext = () => {
    let nextY = miniYear;
    let nextM = miniMonth;
    if (miniMonth === 12) {
      nextM = 1;
      nextY = miniYear + 1;
    } else {
      nextM = miniMonth + 1;
    }
    setMiniYear(nextY);
    setMiniMonth(nextM);
    if (onMonthChange) {
      onMonthChange(nextY, nextM);
    }
  };

  const miniMonthTitle = `${monthNames[miniMonth - 1]} (${miniYear})`;

  return { t, formatCurrency, miniWeekdays, miniCells, datesWithTx, miniMonthTitle, handleMiniPrev, handleMiniNext };
}
