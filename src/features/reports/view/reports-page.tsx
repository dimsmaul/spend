import React from "react";
import { useI18n } from "@/i18n";
import { useReportsPage } from "../hooks/use-reports-page";
import { useReportCharts } from "../hooks/use-report-charts";
import { useMonthlyScore } from "../hooks/use-monthly-score";
import {
  BudgetUsageChart,
  CategoryDonutChart,
  CategoryTrendChart,
  IncomeExpenseChart,
  NetSavingsChart,
  SpendingPaceChart,
  WalletSpendingChart,
} from "../components/report-charts";
import { HealthScoreCard } from "../components/health-score-card";
import { CashflowCards } from "../components/cashflow-cards";
import { CategoryBreakdownCard } from "../components/category-breakdown-card";

export const ReportsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useReportsPage();
  const charts = useReportCharts();
  const score = useMonthlyScore();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("reports.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">
            {t("reports.subtitle", { period: page.period })}
          </p>
        </div>
      </div>

      <HealthScoreCard state={score} />
      <CashflowCards cashflow={page.cashflow} />

      {/* two charts a row once the content card is wide enough */}
      <div className="grid gap-4 @4xl/main:grid-cols-2">
        <IncomeExpenseChart data={charts.flow} />
        <NetSavingsChart data={charts.flow} />
        <CategoryDonutChart slices={charts.share} />
        <SpendingPaceChart data={charts.pace} />
        <CategoryTrendChart {...charts.trend} />
        <WalletSpendingChart slices={charts.wallets} />
        <BudgetUsageChart data={charts.budgetUsage} />
      </div>

      <CategoryBreakdownCard categories={page.categoryBreakdown} />
    </div>
  );
};
