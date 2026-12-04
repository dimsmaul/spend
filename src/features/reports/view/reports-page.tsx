import React from "react";
import { Tags } from "lucide-react";
import { useI18n } from "@/i18n";
import { FilterBar, MultiSelectFilter, WalletFilter } from "@/components/filters";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useWallets } from "@/features/wallets";
import { categoryOptions, filterTransactions, ALL_DATES, LIST_FILTERS, useTransactions } from "@/features/transactions";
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
  const { data: transactions = [] } = useTransactions();
  const { data: wallets = [] } = useWallets();
  const filters = useUrlFilters({ wallet: [] as string[], category: [] as string[] });
  const { wallet, category } = filters.values;
  const shown = filterTransactions(transactions, { ...LIST_FILTERS, wallets: wallet, categories: category }, ALL_DATES);
  const page = useReportsPage(shown);
  const charts = useReportCharts(shown, category);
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

      <FilterBar active={filters.active} onClear={filters.clear}>
        <WalletFilter wallets={wallets} selected={wallet} onChange={(wallet) => filters.set({ wallet })} />
        <MultiSelectFilter
          icon={<Tags />}
          label={t("filters.categories")}
          allLabel={t("filters.allCategories")}
          someLabel={(count) => t("filters.someCategories", { count })}
          options={categoryOptions(transactions).map((c) => ({ value: c, label: c }))}
          selected={category}
          onChange={(category) => filters.set({ category })}
        />
      </FilterBar>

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
