import React from "react";
import { useI18n } from "@/i18n";
import { useReportsPage } from "../hooks/use-reports-page";
import { HealthScoreCard } from "../components/health-score-card";
import { CashflowCards } from "../components/cashflow-cards";
import { CategoryBreakdownCard } from "../components/category-breakdown-card";

export const ReportsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useReportsPage();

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

      <HealthScoreCard savingsRate={page.savingsRate} />
      <CashflowCards cashflow={page.cashflow} />
      <CategoryBreakdownCard categories={page.categoryBreakdown} />
    </div>
  );
};
