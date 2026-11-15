import React from "react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useI18n } from "@/i18n";

interface CashflowCardsProps {
  cashflow: { income: number; expense: number; netSavings: number };
}

export const CashflowCards: React.FC<CashflowCardsProps> = ({ cashflow }) => {
  const { t, formatCurrency } = useI18n();
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="text-xs">{t("reports.inflow")}</CardDescription>
          <CardTitle className="text-2xl font-bold">
            +{formatCurrency(cashflow.income)}
          </CardTitle>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="text-xs">{t("reports.outflow")}</CardDescription>
          <CardTitle className="text-2xl font-bold">
            -{formatCurrency(cashflow.expense)}
          </CardTitle>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardDescription className="text-xs">{t("reports.netSavings")}</CardDescription>
          <CardTitle className="text-2xl font-bold">
            {formatCurrency(cashflow.netSavings)}
          </CardTitle>
        </CardHeader>
      </Card>
    </div>
  );
};
