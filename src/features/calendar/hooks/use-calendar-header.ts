import { useState, useEffect } from "react";
import { useI18n } from "@/i18n";
import { getMonthNames, getWeekdayHeaders } from "./calendar-utils";

export interface UseCalendarHeaderOptions {
  year: number;
  month: number;
  onMonthSelect?: (month: number) => void;
  onYearSelect?: (year: number) => void;
}

export function useCalendarHeader({ year, month, onMonthSelect, onYearSelect }: UseCalendarHeaderOptions) {
  const { t } = useI18n();
  const monthNames = getMonthNames(t);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(year);

  useEffect(() => {
    setPickerYear(year);
  }, [year]);

  const handleOpenChange = (open: boolean) => {
    setIsPopoverOpen(open);
    if (open) {
      setPickerYear(year);
    }
  };

  const handleMonthClick = (monthNum: number) => {
    onMonthSelect?.(monthNum);
    if (pickerYear !== year) {
      onYearSelect?.(pickerYear);
    }
    setIsPopoverOpen(false);
  };

  const handlePrevYear = () => {
    setPickerYear((prev) => prev - 1);
  };

  const handleNextYear = () => {
    setPickerYear((prev) => prev + 1);
  };

  const handleYearOptionClick = (optYear: number) => {
    setPickerYear(optYear);
    onYearSelect?.(optYear);
  };

  return {
    t,
    monthNames,
    monthLabel: monthNames[month - 1],
    isPopoverOpen,
    pickerYear,
    handleOpenChange,
    handleMonthClick,
    handlePrevYear,
    handleNextYear,
    handleYearOptionClick,
  };
}

export function useWeekdayHeaders() {
  const { t } = useI18n();
  return getWeekdayHeaders(t);
}
