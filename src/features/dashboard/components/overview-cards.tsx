import React from "react";
import { Wallet, ArrowLeftRight, PiggyBank } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";

interface OverviewCardsProps {
  netWorth: number;
  totalCash: number;
  spentBudget: number;
  targetBudget: number;
  budgetPercentage: number;
  monthIncome: number;
  monthExpense: number;
}

export const OverviewCards: React.FC<OverviewCardsProps> = ({
  netWorth,
  totalCash,
  spentBudget,
  targetBudget,
  budgetPercentage,
  monthIncome,
  monthExpense,
}) => {
  const { t, formatCurrency } = useI18n();
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">{t("dashboard.netWorth")}</CardTitle>
          <Wallet className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{formatCurrency(netWorth)}</div>
          <p className="text-xs text-muted-foreground mt-1">
            {t("dashboard.liquidCash", { amount: formatCurrency(totalCash) })}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">{t("dashboard.monthBudget")}</CardTitle>
          <PiggyBank className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-baseline justify-between">
            <div className="text-2xl font-bold">{formatCurrency(spentBudget)}</div>
            <span className="text-xs text-muted-foreground">
              {t("dashboard.limit", { amount: formatCurrency(targetBudget) })}
            </span>
          </div>
          <Progress value={budgetPercentage} className="h-2" />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{t("dashboard.left", { amount: formatCurrency(targetBudget - spentBudget) })}</span>
            <span>{budgetPercentage}%</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">{t("dashboard.cashFlow")}</CardTitle>
          <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div
            className={`text-2xl font-bold ${
              monthIncome - monthExpense >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
            }`}
          >
            {monthIncome - monthExpense >= 0 ? "+" : "-"}
            {formatCurrency(Math.abs(monthIncome - monthExpense))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{t("dashboard.cashFlowIncome", { amount: formatCurrency(monthIncome) })}</span>
            <span>{t("dashboard.cashFlowExpense", { amount: formatCurrency(monthExpense) })}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
