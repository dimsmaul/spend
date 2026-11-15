import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";

interface BudgetOverviewCardProps {
  totalSpent: number;
  totalTarget: number;
  remaining: number;
  overallPct: number;
  period: string;
}

export const BudgetOverviewCard: React.FC<BudgetOverviewCardProps> = ({
  totalSpent,
  totalTarget,
  remaining,
  overallPct,
  period,
}) => {
  const { t, formatCurrency } = useI18n();
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>{t("budget.overallSummary")}</span>
          <span>{t("budget.usedPct", { pct: overallPct })}</span>
        </div>
        <div className="flex items-baseline justify-between mt-1">
          <CardTitle className="text-3xl font-bold">{formatCurrency(totalSpent)}</CardTitle>
          <span className="text-sm text-muted-foreground">
            {t("budget.limitLabel", { amount: formatCurrency(totalTarget) })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Progress value={overallPct} className="h-2" />
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>{t("budget.remainingLabel", { amount: formatCurrency(remaining) })}</span>
          <span>{t("budget.period", { period })}</span>
        </div>
      </CardContent>
    </Card>
  );
};
