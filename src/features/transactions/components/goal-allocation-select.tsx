import React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { Goal } from "@/types";
import { goalIcon, goalRemainingAmount, hasGoal } from "../hooks/transactions-utils";

interface GoalAllocationSelectProps {
  goals: Goal[];
  value: string;
  onChange: (goalId: string) => void;
  testId: string;
  ariaLabel: string;
  hint: string;
}

export const GoalAllocationSelect: React.FC<GoalAllocationSelectProps> = ({
  goals,
  value,
  onChange,
  testId,
  ariaLabel,
  hint,
}) => {
  const { t, formatCurrency } = useI18n();
  if (goals.length === 0) return null;

  return (
    <Field className="gap-1">
      <div className="flex items-center justify-between">
        <FieldLabel className="text-xs font-medium text-muted-foreground">{t("transactions.goalAlloc")}</FieldLabel>
        {hasGoal(value) && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => onChange("")}
            className="h-auto p-0 text-[11px] text-muted-foreground hover:underline hover:bg-transparent"
          >
            {t("transactions.clearChoice")}
          </Button>
        )}
      </div>
      <Select value={value || "none"} onValueChange={(val) => onChange(val === "none" || !val ? "" : val)}>
        <SelectTrigger data-testid={testId} aria-label={ariaLabel}>
          <SelectValue placeholder={t("transactions.noGoal")} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none" label={t("transactions.noGoal")}>
            <span className="text-muted-foreground">{t("transactions.noGoal")}</span>
          </SelectItem>
          {goals.map((g) => (
            <SelectItem key={g.id} value={g.id} label={`${goalIcon(g)} ${g.name}`}>
              <div className="flex items-center justify-between w-full gap-2">
                <span>{goalIcon(g)} {g.name}</span>
                <span className="text-xs text-muted-foreground font-mono">
                  {t("transactions.goalRemaining", { amount: formatCurrency(goalRemainingAmount(g)) })}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hasGoal(value) && (
        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">{hint}</p>
      )}
    </Field>
  );
};
