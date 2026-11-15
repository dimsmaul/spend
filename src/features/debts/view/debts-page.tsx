import React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { RowsSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { useDebtsPage } from "../hooks/use-debts-page";
import { useCreateDebtForm } from "../hooks/use-create-debt-form";
import { useEditDebtForm } from "../hooks/use-edit-debt-form";
import { usePayDebtForm } from "../hooks/use-pay-debt-form";
import { DebtSummary } from "../components/debt-summary";
import { DebtTabs } from "../components/debt-tabs";
import { DebtCard } from "../components/debt-card";
import { CreateDebtDialog } from "../components/create-debt-dialog";
import { EditDebtDialog } from "../components/edit-debt-dialog";
import { PayDebtDialog } from "../components/pay-debt-dialog";

export const DebtsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useDebtsPage();
  const createForm = useCreateDebtForm(page.wallets);
  const editForm = useEditDebtForm();
  const payForm = usePayDebtForm(page.wallets);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("debts.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("debts.subtitle")}</p>
        </div>

        <Button onClick={createForm.open} className="gap-1.5">
          <Plus className="h-4 w-4" /> {t("debts.recordDebt")}
        </Button>
      </div>

      {(page.pageError || page.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.pageError || t("debts.errors.loadFailed")}
        </p>
      )}

      <DebtSummary totalOwedToMe={page.totalOwedToMe} totalOwedByMe={page.totalOwedByMe} />

      <DebtTabs active={page.activeTab} onChange={page.setActiveTab} />

      <div className="space-y-3">
        {page.isLoading && <RowsSkeleton count={4} />}
        {!page.isLoading && page.filteredDebts.length === 0 && !page.loadError && (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {t("debts.empty")}
          </div>
        )}
        {page.pagination.pageItems.map((d) => (
          <DebtCard
            key={d.id}
            debt={d}
            busy={page.busyIds.includes(d.id)}
            onPay={payForm.open}
            onSettle={page.settle}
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

      <CreateDebtDialog state={createForm} wallets={page.wallets} />
      <EditDebtDialog state={editForm} />
      <PayDebtDialog state={payForm} wallets={page.wallets} />
    </div>
  );
};
