import React from "react";
import { ListChecks, Plus, ReceiptText } from "lucide-react";
import { FinancialCalendar } from "@/features/calendar";
import { Button } from "@/components/ui/button";
import { CalculatorModal } from "@/components/calculator/CalculatorModal";
import { useI18n } from "@/i18n";
import { RowsSkeleton } from "@/components/list-skeleton";
import { useTransactionsPage } from "../hooks/use-transactions-page";
import { TransactionFilterBar } from "../components/transaction-filter-bar";
import { TransactionViewSwitch } from "../components/transaction-view-switch";
import { TransactionList } from "../components/transaction-list";
import { CreateTransactionDialog } from "../components/create-transaction-dialog";
import { EditTransactionDialog } from "../components/edit-transaction-dialog";
import { ScanReceiptDialog } from "../components/scan-receipt-dialog";
import { ConvertTransferDialog } from "../components/convert-transfer-dialog";
import { BulkEditBar } from "../components/bulk-edit-bar";
import { BulkEditDialog } from "../components/bulk-edit-dialog";
import { RecurringFormDialog } from "@/features/recurring/components/recurring-form-dialog";

export const TransactionsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useTransactionsPage();
  const { createForm, editForm, scan } = page;

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("transactions.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("transactions.subtitle")}</p>
        </div>

        {/* Add on the left, List/Calendar on the right: one row, space between */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 lg:w-auto lg:justify-end">
          <Button onClick={scan.open} variant="outline" className="gap-1.5">
            <ReceiptText className="h-4 w-4" /> {t("transactions.scanReceipt")}
          </Button>

          <Button onClick={createForm.open} className="gap-1.5">
            <Plus className="h-4 w-4" /> {t("transactions.manualEntry")}
          </Button>

          {page.viewMode === "list" && !page.bulk.active && (
            <Button onClick={page.bulk.start} variant="outline" className="gap-1.5" data-testid="bulk-select">
              <ListChecks className="h-4 w-4" /> {t("transactions.bulk.select")}
            </Button>
          )}

          <TransactionViewSwitch viewMode={page.viewMode} onViewModeChange={page.setViewMode} />
        </div>
      </div>

      <TransactionFilterBar
        filters={page.txFilters.filters}
        onChange={page.txFilters.setFilters}
        onClear={page.txFilters.clearFilters}
        activeCount={page.txFilters.activeFilters}
        wallets={page.wallets}
        categoryOptions={page.categoryOptions}
        showRange={page.viewMode === "list"}
      />

      {/* Main View: Calendar or Transaction List */}
      {page.viewMode === "calendar" ? (
        <>
          <div className="text-xs font-medium text-muted-foreground">{t("transactions.calendarTitle")}</div>
          <FinancialCalendar transactions={page.filteredTransactions} />
        </>
      ) : (
        <>
          {page.bulk.active && <BulkEditBar state={page.bulk} />}
          <TransactionList
            transactions={page.infinite.visibleItems}
            loading={page.isLoading}
            onEdit={editForm.open}
            onDelete={page.deleteTransaction}
            isDeleting={page.isDeleting}
            wallets={page.wallets}
            onMakeRecurring={page.makeRecurring}
            onConvertToTransfer={page.convertToTransfer}
            selection={page.bulk.active ? page.bulk : undefined}
          />
          {page.infinite.hasMore && (
            <div ref={page.infinite.sentinelRef}>
              <RowsSkeleton count={2} />
            </div>
          )}
        </>
      )}

      <CreateTransactionDialog state={createForm} wallets={page.wallets} />
      <ScanReceiptDialog state={scan} wallets={page.wallets} />
      <EditTransactionDialog
        state={editForm}
        wallets={page.wallets}
        onDelete={() => editForm.editingTx && page.deleteTransaction(editForm.editingTx.id)}
        isDeleting={!!editForm.editingTx && page.isDeleting(editForm.editingTx.id)}
        onMakeRecurring={page.makeRecurring}
        onConvertToTransfer={page.convertToTransfer}
        onRevertTransfer={page.revertTransfer}
      />
      <ConvertTransferDialog state={page.convert} />
      <BulkEditDialog state={page.bulk} wallets={page.wallets} categoryOptions={page.categoryOptions} />
      <RecurringFormDialog state={page.recurringForm} />

      {/* Quick Calculator Modal */}
      <CalculatorModal
        isOpen={createForm.isCalculatorOpen}
        onClose={() => createForm.setCalculatorOpen(false)}
        onApply={createForm.applyCalculator}
        initialValue={Number(createForm.form.watch("amount")) || 0}
      />

      {/* Edit Calculator Modal */}
      <CalculatorModal
        isOpen={editForm.isCalculatorOpen}
        onClose={() => editForm.setCalculatorOpen(false)}
        onApply={editForm.applyCalculator}
        initialValue={Number(editForm.form.watch("amount")) || 0}
      />
    </div>
  );
};
