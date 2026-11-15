import React from "react";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useBudgetDetailPage } from "../hooks/use-budget-detail-page";
import { BudgetDetailSummary } from "../components/budget-detail-summary";
import { BudgetTransactionList } from "../components/budget-transaction-list";

export const BudgetDetailPage: React.FC = () => {
  const { t } = useI18n();
  const page = useBudgetDetailPage();
  const { budget } = page;

  if (page.budgetError && !budget) {
    return (
      <p role="alert" className="py-12 text-center text-sm text-destructive">
        {t("common.loadFailed")}
      </p>
    );
  }

  if (page.isBudgetLoading && !budget) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        {t("budget.detailLoading")}
      </div>
    );
  }

  if (!budget) {
    return (
      <div className="space-y-4 py-8 text-center">
        <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto" />
        <h2 className="text-lg font-semibold">{t("budget.notFoundTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("budget.notFoundDesc")}</p>
        <Button onClick={page.goBack} variant="outline" className="gap-2">
          <ArrowLeft className="h-4 w-4" /> {t("budget.backToList")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Back Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={page.goBack} aria-label={t("budget.backAria")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t("budget.detailTitle", { category: budget.category })}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("budget.detailSubtitle", { period: budget.period || page.currentPeriod })}
            </p>
          </div>
        </div>
      </div>

      <BudgetDetailSummary
        budget={budget}
        pct={page.pct}
        isOver={page.isOver}
        remaining={page.remaining}
        txCount={page.matchingTransactions.length}
      />

      <BudgetTransactionList transactions={page.matchingTransactions} />
    </div>
  );
};
