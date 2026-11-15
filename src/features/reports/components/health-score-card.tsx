import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";

interface HealthScoreCardProps {
  savingsRate: number;
}

export const HealthScoreCard: React.FC<HealthScoreCardProps> = ({ savingsRate }) => {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <CardDescription className="text-xs">{t("reports.healthScore")}</CardDescription>
            <div className="flex items-baseline gap-2">
              <CardTitle className="text-3xl font-bold">86</CardTitle>
              <span className="text-sm text-muted-foreground">/ 100</span>
            </div>
          </div>
          <Badge variant="outline" className="text-xs">
            {t("reports.veryHealthy")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {t("reports.healthBefore")} <span className="font-semibold text-foreground">{savingsRate}%</span> {t("reports.healthAfter")}
        </p>
      </CardContent>
    </Card>
  );
};
