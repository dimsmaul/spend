import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CalendarCell } from "../hooks/calendar-utils";
import { cn } from "@/lib/utils";

export interface CalendarMiniCalendarProps {
  label: string;
  title: string;
  prevLabel: string;
  nextLabel: string;
  weekdays: string[];
  cells: CalendarCell[];
  datesWithTx: Set<string>;
  selectedDate: string | null;
  onPrev: () => void;
  onNext: () => void;
  onDateSelect: (dateStr: string) => void;
}

export const CalendarMiniCalendar: React.FC<CalendarMiniCalendarProps> = ({
  label,
  title,
  prevLabel,
  nextLabel,
  weekdays,
  cells,
  datesWithTx,
  selectedDate,
  onPrev,
  onNext,
  onDateSelect,
}) => (
  <div
    data-slot="mini-calendar"
    role="region"
    aria-label={label}
    className="rounded-lg border bg-card p-2.5 space-y-2"
  >
    {/* Mini Calendar Header */}
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-foreground">{title}</span>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 p-0"
          onClick={onPrev}
          aria-label={prevLabel}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 p-0"
          onClick={onNext}
          aria-label={nextLabel}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>

    {/* Mini Weekday Headers */}
    <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-medium text-muted-foreground">
      {weekdays.map((dayLabel, idx) => (
        <div key={`${dayLabel}-${idx}`} className="py-0.5">
          {dayLabel}
        </div>
      ))}
    </div>

    {/* Mini Date Grid */}
    <div className="grid grid-cols-7 gap-0.5">
      {cells.map((cell) => {
        const isSelected = selectedDate === cell.dateString;
        const hasTx = datesWithTx.has(cell.dateString);

        return (
          <Button
            key={`mini-${cell.dateString}`}
            type="button"
            variant="ghost"
            data-mini-date={cell.dateString}
            onClick={() => onDateSelect(cell.dateString)}
            className={cn(
              "flex flex-col items-center justify-center h-6 w-full rounded text-[11px] transition-colors relative",
              cell.isCurrentMonth
                ? "text-foreground hover:bg-accent/60"
                : "text-muted-foreground/40",
              isSelected
                ? "bg-primary text-primary-foreground font-semibold hover:bg-primary"
                : cell.isToday
                ? "border border-primary font-bold"
                : ""
            )}
            title={cell.dateString}
          >
            <span>{cell.dayNumber}</span>
            {hasTx && !isSelected && (
              <span className="absolute bottom-0.5 size-1 rounded-full bg-primary/70" />
            )}
          </Button>
        );
      })}
    </div>
  </div>
);
