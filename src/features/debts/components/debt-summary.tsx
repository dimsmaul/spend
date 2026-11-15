import React from "react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";

interface DebtSummaryProps {
  totalOwedToMe: number;
  totalOwedByMe: number;
}

export const DebtSummary: React.FC<DebtSummaryProps> = ({ totalOwedToMe, totalOwedByMe }) => {
  const { t, formatCurrency } = useI18n();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="text-xs">{t("debts.receivableCardTitle")}</CardDescription>
          <CardTitle className="text-2xl font-bold">{formatCurrency(totalOwedToMe)}</CardTitle>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="text-xs">{t("debts.payableCardTitle")}</CardDescription>
          <CardTitle className="text-2xl font-bold">{formatCurrency(totalOwedByMe)}</CardTitle>
        </CardHeader>
      </Card>
    </div>
  );
};
