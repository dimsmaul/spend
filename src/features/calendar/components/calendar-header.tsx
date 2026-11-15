import React from "react";
import { ChevronLeft, ChevronRight, ChevronDown, Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useCalendarHeader, useWeekdayHeaders } from "../hooks/use-calendar-header";
import { cn } from "@/lib/utils";
import { ButtonGroup } from "@/components/ui/button-group";

export interface CalendarHeaderProps {
  year: number;
  month: number;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onTodayReset: () => void;
  onMonthSelect?: (month: number) => void;
  onYearSelect?: (year: number) => void;
  yearOptions?: number[];
  showWeekdayRow?: boolean;
  className?: string;
  onToggleSidebarMobile?: () => void;
  isMobileSidebarOpen?: boolean;
  activeFilterCount?: number;
  totalCategoriesCount?: number;
  viewMode?: "month" | "week" | "day";
  onViewModeChange?: (mode: "month" | "week" | "day") => void;
  onNewTransaction?: () => void;
}

export interface CalendarWeekdayRowProps {
  className?: string;
}

export const CalendarWeekdayRow: React.FC<CalendarWeekdayRowProps> = ({ className }) => {
  const WEEKDAY_HEADERS = useWeekdayHeaders();
  return (
    <div
      role="row"
      className={cn(
        "grid grid-cols-7 border-b border-border/70 bg-transparent text-muted-foreground py-2 text-center text-xs sm:text-sm font-normal",
        className
      )}
    >
      {WEEKDAY_HEADERS.map((dayLabel) => (
        <div key={dayLabel} role="columnheader" className="truncate px-1">
          {dayLabel}
        </div>
      ))}
    </div>
  );
};

export const CalendarHeader: React.FC<CalendarHeaderProps> = ({
  year,
  month,
  onPrevMonth,
  onNextMonth,
  onTodayReset,
  onMonthSelect,
  onYearSelect,
  yearOptions,
  showWeekdayRow = false,
  className,
}) => {
  const {
    t,
    monthNames: INDONESIAN_MONTHS,
    isPopoverOpen,
    pickerYear,
    handleOpenChange,
    handleMonthClick,
    handlePrevYear,
    handleNextYear,
    handleYearOptionClick,
  } = useCalendarHeader({ year, month, onMonthSelect, onYearSelect });

  return (
    <div className={cn("w-full flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3 w-full">
        {/* Left controls: Today button, Prev/Next chevrons, Period title */}
        <div className="flex w-full gap-1.5 sm:gap-3">
          {/* Today Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={onTodayReset}
            aria-label={t("calendar.today")}
            className="h-8 gap-1.5 px-2.5 max-[480px]:aspect-square max-[480px]:p-0 font-medium text-xs sm:text-sm"
          >
            <CalendarIcon className="size-3.5 sm:size-4 shrink-0 opacity-80" aria-hidden="true" />
            <span className="max-[480px]:sr-only">{t("calendar.today")}</span>
          </Button>


        </div>

        {/* Right side controls are completely omitted per requirement R2 */}
        <div className="flex gap-1.5 sm:gap-3 items-center">
          {/* Month & Year Title Popover */}
          <div className="flex items-center gap-2 pl-0.5 sm:pl-1">
            <Popover open={isPopoverOpen} onOpenChange={handleOpenChange}>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto py-1 px-2 gap-1.5 font-bold hover:bg-accent/60"
                    aria-label={t("calendar.pickMonthYear", { period: `${INDONESIAN_MONTHS[month - 1]} ${year}` })}
                  >
                    <h2 className="text-base sm:text-lg md:text-xl font-bold tracking-tight text-foreground whitespace-nowrap">
                      {INDONESIAN_MONTHS[month - 1]} {year}
                    </h2>
                    <ChevronDown className="h-4 w-4 opacity-70 shrink-0" aria-hidden="true" />
                  </Button>
                }
              />
              <PopoverContent className="w-64 p-3 z-50 bg-popover" align="center">
                {/* Year selector controls */}
                <div className="flex items-center justify-between pb-2 border-b border-border/60">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={t("calendar.prevYear")}
                    onClick={handlePrevYear}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="font-semibold text-sm select-none">
                    {pickerYear}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={t("calendar.nextYear")}
                    onClick={handleNextYear}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                {/* Optional Year Chips */}
                {yearOptions && yearOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1 justify-center py-1.5 border-b border-border/60 max-h-24 overflow-y-auto">
                    {yearOptions.map((optYear) => (
                      <Button
                        key={optYear}
                        type="button"
                        variant={pickerYear === optYear ? "default" : "outline"}
                        size="sm"
                        className="h-6 px-2 text-xs"
                        onClick={() => handleYearOptionClick(optYear)}
                      >
                        {optYear}
                      </Button>
                    ))}
                  </div>
                )}

                {/* 12-button Month Grid */}
                <div className="grid grid-cols-3 gap-1.5 pt-2">
                  {INDONESIAN_MONTHS.map((monthName, idx) => {
                    const monthNum = idx + 1;
                    const isSelected = monthNum === month && pickerYear === year;
                    return (
                      <Button
                        key={monthName}
                        type="button"
                        variant={isSelected ? "default" : "ghost"}
                        size="sm"
                        className="h-8 text-xs font-medium"
                        aria-label={monthName}
                        onClick={() => handleMonthClick(monthNum)}
                      >
                        {monthName.slice(0, 3)}
                      </Button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Grouped Chevrons */}
          <ButtonGroup>
            <Button
              variant="outline"
              size="icon"
              onClick={onPrevMonth}
              aria-label={t("calendar.prevMonth")}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onNextMonth}
              aria-label={t("calendar.nextMonth")}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </ButtonGroup>
        </div>
      </div>

      {showWeekdayRow && <CalendarWeekdayRow />}
    </div>
  );
};

export default CalendarHeader;
