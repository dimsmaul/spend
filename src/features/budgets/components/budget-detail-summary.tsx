import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import type { Budget } from "../types";

interface BudgetDetailSummaryProps {
  budget: Budget;
  pct: number;
  isOver: boolean;
  remaining: number;
  txCount: number;
}

export const BudgetDetailSummary: React.FC<BudgetDetailSummaryProps> = ({ budget, pct, isOver, remaining, txCount }) => {
  const { t, formatCurrency } = useI18n();
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>{t("budget.realization")}</span>
          <Badge variant={isOver ? "destructive" : "secondary"}>
            {t("budget.usedPct", { pct })}
          </Badge>
        </div>
        <div className="flex items-baseline justify-between mt-1">
          <CardTitle className="text-3xl font-bold">
            {formatCurrency(budget.spent_amount)}
          </CardTitle>
          <span className="text-sm text-muted-foreground">
            {t("budget.limitLabel", { amount: formatCurrency(budget.target_amount) })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Progress value={Math.min(pct, 100)} className="h-2" />
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>
            {isOver
              ? t("budget.exceeded", { amount: formatCurrency(budget.spent_amount - budget.target_amount) })
              : t("budget.remainingCap", { amount: formatCurrency(remaining) })}
          </span>
          <span>{t("budget.txRecorded", { count: txCount })}</span>
        </div>
      </CardContent>
    </Card>
  );
};
