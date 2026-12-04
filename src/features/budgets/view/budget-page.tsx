import React from "react";
import { CalendarRange, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { CardGridSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { ChoiceFilter, EmptyList, FilterBar, SearchFilter } from "@/components/filters";
import { useBudgetPage } from "../hooks/use-budget-page";
import { useCreateBudgetForm } from "../hooks/use-create-budget-form";
import { useEditBudgetForm } from "../hooks/use-edit-budget-form";
import { BudgetOverviewCard } from "../components/budget-overview-card";
import { BudgetCard } from "../components/budget-card";
import { CreateBudgetDialog } from "../components/create-budget-dialog";
import { EditBudgetDialog } from "../components/edit-budget-dialog";

export const BudgetPage: React.FC = () => {
  const { t, locale } = useI18n();
  const page = useBudgetPage();
  const createForm = useCreateBudgetForm(page.period);
  const editForm = useEditBudgetForm();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("budget.pageTitle")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("budget.pageSubtitle")}</p>
        </div>

        <Button onClick={createForm.open} className="gap-2">
          <Plus className="h-4 w-4" /> {t("budget.newTarget")}
        </Button>
      </div>

      {(page.actionError || page.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.actionError || t("common.loadFailed")}
        </p>
      )}

      <BudgetOverviewCard
        totalSpent={page.totalSpent}
        totalTarget={page.totalTarget}
        remaining={page.remaining}
        overallPct={page.overallPct}
        period={page.period}
      />

      <FilterBar active={page.filters.active} onClear={page.filters.clear}>
        <ChoiceFilter
          icon={<CalendarRange />}
          label={t("filters.budgetPeriod")}
          value={page.period}
          onChange={(period) => page.filters.set({ period: period === page.currentPeriod ? "" : period })}
          options={page.periods.map((p) => ({
            value: p,
            label: new Date(`${p}-01T00:00:00`).toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
              month: "long",
              year: "numeric",
            }),
          }))}
        />
        <SearchFilter
          value={page.filters.values.q}
          onChange={(q) => page.filters.set({ q })}
          placeholder={t("filters.searchName")}
        />
        <ChoiceFilter
          label={t("filters.status")}
          value={page.filters.values.status}
          onChange={(status) => page.filters.set({ status })}
          options={[
            { value: "ALL", label: t("filters.allStatuses") },
            { value: "over", label: t("filters.overBudget") },
            { value: "near", label: t("filters.nearLimit") },
            { value: "ok", label: t("filters.onTrack") },
          ]}
        />
      </FilterBar>

      {/* Category Budget Cards Grid */}
      {!page.isLoading && page.budgets.length === 0 && !page.loadError && (
        <EmptyList filtered={page.hasBudgets} emptyText={t("budget.empty")} />
      )}
      {page.isLoading && <CardGridSkeleton count={6} columns={3} />}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {page.pagination.pageItems.map((b) => (
          <BudgetCard
            key={b.id}
            budget={b}
            onOpen={page.openDetail}
            onEdit={editForm.open}
            onDelete={page.remove}
            deleting={page.deletingIds.includes(b.id)}
          />
        ))}
      </div>
      <ListPagination
        page={page.pagination.page}
        pageCount={page.pagination.pageCount}
        onPageChange={page.pagination.setPage}
      />

      <CreateBudgetDialog state={createForm} />
      <EditBudgetDialog state={editForm} />
    </div>
  );
};
