import React from "react";
import { PiggyBank, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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

const VALUE = "text-2xl font-semibold tabular-nums @[250px]/card:text-3xl";
const FOOTER = "flex-col items-start gap-1.5 text-sm";

/** The four summary cards, laid out like shadcn's dashboard-01 section cards. */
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
  const cashFlow = monthIncome - monthExpense;

  return (
    <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs @xl/main:grid-cols-2 @5xl/main:grid-cols-4 dark:*:data-[slot=card]:bg-card">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription>{t("dashboard.netWorth")}</CardDescription>
          <CardTitle className={VALUE}>{formatCurrency(netWorth)}</CardTitle>
          <CardAction>
            <Wallet className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardFooter className={FOOTER}>
          <div className="text-muted-foreground">
            {t("dashboard.liquidCash", { amount: formatCurrency(totalCash) })}
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>{t("dashboard.monthBudget")}</CardDescription>
          <CardTitle className={VALUE}>{formatCurrency(spentBudget)}</CardTitle>
          <CardAction>
            <Badge variant="outline">
              <PiggyBank />
              {budgetPercentage}%
            </Badge>
          </CardAction>
        </CardHeader>
        <CardFooter className={FOOTER}>
          <Progress value={budgetPercentage} className="w-full" />
          <div className="flex w-full flex-wrap justify-between gap-x-2 text-muted-foreground">
            <span>{t("dashboard.limit", { amount: formatCurrency(targetBudget) })}</span>
            <span>{t("dashboard.left", { amount: formatCurrency(targetBudget - spentBudget) })}</span>
          </div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>{t("dashboard.monthIncome")}</CardDescription>
          <CardTitle className={VALUE}>{formatCurrency(monthIncome)}</CardTitle>
          <CardAction>
            <TrendingUp className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardFooter className={FOOTER}>
          <div className="text-muted-foreground">{t("dashboard.thisPeriod")}</div>
        </CardFooter>
      </Card>

      <Card className="@container/card">
        <CardHeader>
          <CardDescription>{t("dashboard.monthExpense")}</CardDescription>
          <CardTitle className={VALUE}>{formatCurrency(monthExpense)}</CardTitle>
          <CardAction>
            <TrendingDown className="size-4 text-muted-foreground" />
          </CardAction>
        </CardHeader>
        <CardFooter className={FOOTER}>
          <div className="text-muted-foreground">
            {t("dashboard.cashFlow")}: {cashFlow >= 0 ? "+" : "-"}
            {formatCurrency(Math.abs(cashFlow))}
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};
