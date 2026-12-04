import React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { RowsSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { ChoiceFilter, EmptyList, FilterBar, SearchFilter, WalletFilter } from "@/components/filters";
import { useRecurringPage } from "../hooks/use-recurring-page";
import { useRecurringForm } from "../hooks/use-recurring-form";
import { RecurringWalletWarning } from "../components/recurring-wallet-warning";
import { RecurringSummary } from "../components/recurring-summary";
import { RecurringRuleCard } from "../components/recurring-rule-card";
import { RecurringFormDialog } from "../components/recurring-form-dialog";

export const RecurringPage: React.FC = () => {
  const { t } = useI18n();
  const page = useRecurringPage();
  const ruleForm = useRecurringForm(page.wallets);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("recurring.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("recurring.subtitle")}</p>
        </div>

        <Button onClick={ruleForm.openCreate} className="gap-1.5">
          <Plus className="h-4 w-4" /> {t("recurring.addSchedule")}
        </Button>
      </div>

      {(page.pageError || page.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.pageError || t("recurring.errors.loadFailed")}
        </p>
      )}

      <RecurringWalletWarning rules={page.rulesWithoutWallet} />

      <RecurringSummary totalMonthlyCommitment={page.totalMonthlyCommitment} activeCount={page.activeCount} />

      <FilterBar active={page.filters.active} onClear={page.filters.clear}>
        <SearchFilter
          value={page.filters.values.q}
          onChange={(q) => page.filters.set({ q })}
          placeholder={t("filters.searchName")}
        />
        <ChoiceFilter
          label={t("filters.type")}
          value={page.filters.values.type}
          onChange={(type) => page.filters.set({ type })}
          options={[
            { value: "ALL", label: t("filters.allTypes") },
            { value: "EXPENSE", label: t("common.expense") },
            { value: "INCOME", label: t("common.income") },
            { value: "TRANSFER", label: t("common.transfer") },
          ]}
        />
        <ChoiceFilter
          label={t("filters.status")}
          value={page.filters.values.status}
          onChange={(status) => page.filters.set({ status })}
          options={[
            { value: "ALL", label: t("filters.allStatuses") },
            { value: "active", label: t("common.active") },
            { value: "paused", label: t("common.paused") },
          ]}
        />
        <ChoiceFilter
          label={t("filters.interval")}
          value={page.filters.values.interval}
          onChange={(interval) => page.filters.set({ interval })}
          options={[
            { value: "ALL", label: t("filters.allIntervals") },
            ...(["WEEKLY", "MONTHLY", "YEARLY"] as const).map((i) => ({ value: i, label: t(`recurring.intervals.${i}`) })),
          ]}
        />
        <WalletFilter
          wallets={page.wallets}
          selected={page.filters.values.wallet}
          onChange={(wallet) => page.filters.set({ wallet })}
        />
      </FilterBar>

      {/* Rules List */}
      <div className="space-y-3">
        {page.isLoading && <RowsSkeleton count={4} />}
        {!page.isLoading && page.rules.length === 0 && !page.loadError && (
          <EmptyList filtered={page.hasRules} emptyText={t("recurring.empty")} />
        )}
        {page.pagination.pageItems.map((r) => (
          <RecurringRuleCard
            key={r.id}
            rule={r}
            toWalletName={page.wallets.find((w) => w.id === r.to_wallet_id)?.name}
            currency={page.wallets.find((w) => w.id === r.wallet_id)?.currency}
            toggleDisabled={page.isToggling}
            deleteDisabled={page.deletingId === r.id}
            onToggle={page.toggleActive}
            onEdit={ruleForm.openEdit}
            onDelete={page.remove}
          />
        ))}
      </div>
      <ListPagination
        page={page.pagination.page}
        pageCount={page.pagination.pageCount}
        onPageChange={page.pagination.setPage}
      />

      <RecurringFormDialog state={ruleForm} />
    </div>
  );
};
