import React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { CardGridSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { ChoiceFilter, EmptyList, FilterBar, SearchFilter, WalletFilter } from "@/components/filters";
import { useGoalsPage } from "../hooks/use-goals-page";
import { useCreateGoalForm } from "../hooks/use-create-goal-form";
import { useDepositGoalForm } from "../hooks/use-deposit-goal-form";
import { useEditGoalForm } from "../hooks/use-edit-goal-form";
import { EditGoalDialog } from "../components/edit-goal-dialog";
import { GoalsSummary } from "../components/goals-summary";
import { GoalCard } from "../components/goal-card";
import { CreateGoalDialog } from "../components/create-goal-dialog";
import { DepositGoalDialog } from "../components/deposit-goal-dialog";

export const GoalsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useGoalsPage();
  const createForm = useCreateGoalForm();
  const depositForm = useDepositGoalForm();
  const editForm = useEditGoalForm();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("goals.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("goals.subtitle")}</p>
        </div>

        <Button onClick={createForm.open} className="gap-1.5">
          <Plus className="h-4 w-4" /> {t("goals.createGoal")}
        </Button>
      </div>

      {(page.pageError || page.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.pageError || t("goals.errors.loadFailed")}
        </p>
      )}

      <GoalsSummary totalSaved={page.totalSaved} totalTarget={page.totalTarget} overallPct={page.overallPct} />

      <FilterBar active={page.filters.active} onClear={page.filters.clear}>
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
            { value: "active", label: t("filters.inProgress") },
            { value: "done", label: t("filters.completed") },
          ]}
        />
        <WalletFilter
          wallets={page.wallets}
          selected={page.filters.values.wallet}
          onChange={(wallet) => page.filters.set({ wallet })}
        />
      </FilterBar>

      {!page.isLoading && page.cards.length === 0 && !page.loadError && (
        <EmptyList filtered={page.hasGoals} emptyText={t("goals.empty")} />
      )}

      {/* Goals Cards Grid */}
      {page.isLoading && <CardGridSkeleton count={4} />}
      <div className="grid gap-4 md:grid-cols-2">
        {page.pagination.pageItems.map((c) => (
          <GoalCard
            key={c.goal.id}
            goal={c.goal}
            connectedWallets={c.connectedWallets}
            pct={c.pct}
            remaining={c.remaining}
            isComplete={c.isComplete}
            deleteDisabled={page.deletingId === c.goal.id}
            onDeposit={depositForm.open}
            onEdit={editForm.open}
            onDelete={page.remove}
          />
        ))}
      </div>
      <ListPagination
        page={page.pagination.page}
        pageCount={page.pagination.pageCount}
        onPageChange={page.pagination.setPage}
      />

      <CreateGoalDialog state={createForm} />
      <EditGoalDialog state={editForm} />
      <DepositGoalDialog state={depositForm} />
    </div>
  );
};
