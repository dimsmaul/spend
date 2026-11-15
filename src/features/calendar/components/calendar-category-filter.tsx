import React from "react";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/i18n";
import type { DistinctCategory } from "../hooks/calendar-utils";
import { cn } from "@/lib/utils";

export interface CalendarCategoryFilterProps {
  distinctCategories: DistinctCategory[];
  selectedCategories: Set<string>;
  onCategoryToggle: (category: string) => void;
  onSelectAllCategories: () => void;
  onClearAllCategories: () => void;
}

export const CalendarCategoryFilter: React.FC<CalendarCategoryFilterProps> = ({
  distinctCategories,
  selectedCategories,
  onCategoryToggle,
  onSelectAllCategories,
  onClearAllCategories,
}) => {
  const { t } = useI18n();
  return (
    <div
      data-slot="category-filters"
      className="rounded-lg border bg-card p-3 space-y-2.5"
    >
      {/* Header & Controls */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-primary" />
          <span>{t("calendar.categoryFilter")}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={onSelectAllCategories}
          >
            {t("calendar.selectAll")}
          </Button>
          <span className="text-muted-foreground/50 text-[10px]">•</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={onClearAllCategories}
          >
            {t("calendar.clearAll")}
          </Button>
        </div>
      </div>

      {/* Category List */}
      <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
        {distinctCategories.length === 0 ? (
          <div className="text-xs text-muted-foreground py-2 text-center">
            {t("calendar.noCategories")}
          </div>
        ) : (
          distinctCategories.map((cat) => {
            const isSelected = selectedCategories.has(cat.category);

            return (
              <label
                key={cat.category}
                className={cn(
                  "flex items-center gap-2 p-1.5 rounded-md text-xs cursor-pointer select-none transition-colors",
                  isSelected
                    ? "bg-accent/40 text-foreground font-medium"
                    : "text-muted-foreground hover:bg-muted/40"
                )}
              >
                {/* Checkbox Icon */}
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onCategoryToggle(cat.category)}
                  aria-label={cat.category}
                />


                {/* Category Color Dot */}
                <span className={cn("size-2 rounded-full shrink-0", cat.color.dot)} />

                {/* Category Label */}
                <span className="truncate">{cat.category}</span>

                {/* Count */}
                <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
                  ({cat.count})
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
};
