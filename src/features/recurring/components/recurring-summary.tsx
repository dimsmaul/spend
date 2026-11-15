import React from "react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";

interface RecurringSummaryProps {
  totalMonthlyCommitment: number;
  activeCount: number;
}

export const RecurringSummary: React.FC<RecurringSummaryProps> = ({ totalMonthlyCommitment, activeCount }) => {
  const { t, formatCurrency } = useI18n();

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription className="text-xs">{t("recurring.totalCommitment")}</CardDescription>
        <div className="flex items-baseline justify-between mt-1">
          <CardTitle className="text-3xl font-bold">
            {formatCurrency(totalMonthlyCommitment)}
            <span className="text-sm font-normal text-muted-foreground">{t("recurring.perMonth")}</span>
          </CardTitle>
          <Badge variant="outline" className="text-xs font-normal">
            {t("recurring.activeCount", { count: activeCount })}
          </Badge>
        </div>
      </CardHeader>
    </Card>
  );
};
