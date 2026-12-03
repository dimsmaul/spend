import React from "react";
import { useI18n } from "@/i18n";
import { useDashboardPage } from "../hooks/use-dashboard-page";
import { cashFlowSeries } from "../hooks/daily-cash-flow";
import { DashboardFilterBar } from "../components/dashboard-filter-bar";
import { OverviewCards } from "../components/overview-cards";
import { CashFlowChart } from "../components/cash-flow-chart";
import { RecentTransactionsCard } from "../components/recent-transactions-card";

export const DashboardPage: React.FC = () => {
  const { t, locale } = useI18n();
  const page = useDashboardPage();
  const tag = locale === "id" ? "id-ID" : "en-US";

  const day = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(tag, { day: "numeric", month: "short", year: "numeric" });
  const { from, to } = page.range;
  const rangeLabel = from || to ? `${from ? day(from) : "…"} – ${to ? day(to) : "…"}` : t("dashboard.allTime");
  const budgetLabel = new Date(`${page.budgetPeriod}-01T00:00:00`).toLocaleDateString(tag, {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {page.loadError && (
        <p role="alert" className="text-sm text-destructive">
          {t("common.loadFailed")}
        </p>
      )}
      <DashboardFilterBar
        filters={page.filters}
        onChange={page.setFilters}
        onClear={page.clearFilters}
        activeCount={page.activeFilters}
        wallets={page.wallets}
        categoryOptions={page.categoryOptions}
      />
      <OverviewCards
        netWorth={page.netWorth}
        totalCash={page.totalCash}
        walletFilter={
          page.walletFiltered ? { count: page.shownWalletCount, total: page.wallets.length } : undefined
        }
        budgetLabel={budgetLabel}
        spentBudget={page.spentBudget}
        targetBudget={page.targetBudget}
        budgetPercentage={page.budgetPercentage}
        income={page.income}
        expense={page.expense}
        rangeLabel={rangeLabel}
      />
      <CashFlowChart series={cashFlowSeries(page.filtered, page.range)} rangeLabel={rangeLabel} />
      <RecentTransactionsCard
        transactions={page.recentTransactions}
        emptyText={t(page.hasTransactions ? "dashboard.noMatch" : "dashboard.empty")}
      />
    </div>
  );
};
