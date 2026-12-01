import React from "react";
import { useI18n } from "@/i18n";
import { useDashboardPage } from "../hooks/use-dashboard-page";
import { OverviewCards } from "../components/overview-cards";
import { CashFlowChart } from "../components/cash-flow-chart";
import { RecentTransactionsCard } from "../components/recent-transactions-card";

export const DashboardPage: React.FC = () => {
  const { t } = useI18n();
  const page = useDashboardPage();

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {page.loadError && (
        <p role="alert" className="text-sm text-destructive">
          {t("common.loadFailed")}
        </p>
      )}
      <OverviewCards
        netWorth={page.netWorth}
        totalCash={page.totalCash}
        spentBudget={page.spentBudget}
        targetBudget={page.targetBudget}
        budgetPercentage={page.budgetPercentage}
        monthIncome={page.monthIncome}
        monthExpense={page.monthExpense}
      />
      <CashFlowChart transactions={page.transactions} />
      <RecentTransactionsCard transactions={page.recentTransactions} />
    </div>
  );
};
