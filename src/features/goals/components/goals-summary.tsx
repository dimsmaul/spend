import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n/useI18n";

interface GoalsSummaryProps {
  totalSaved: number;
  totalTarget: number;
  overallPct: number;
}

export const GoalsSummary: React.FC<GoalsSummaryProps> = ({ totalSaved, totalTarget, overallPct }) => {
  const { t, formatCurrency } = useI18n();

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription className="text-xs">{t("goals.summaryTitle")}</CardDescription>
        <div className="flex items-baseline justify-between mt-1">
          <CardTitle className="text-3xl font-bold">{formatCurrency(totalSaved)}</CardTitle>
          <span className="text-sm text-muted-foreground">
            {t("goals.summaryLine", { target: formatCurrency(totalTarget), pct: overallPct })}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Progress value={overallPct} className="h-2" />
      </CardContent>
    </Card>
  );
};
