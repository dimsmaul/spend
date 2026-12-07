import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { useTransactions, useDeleteTransaction } from "../query/queries";
import type { TransactionViewMode } from "../types";
import { useCategories } from "@/features/categories";
import { ALL_DATES, categoryOptions, filterTransactions, useTransactionFilters } from "./transaction-filters";
import { useTransactionLookups } from "./use-transaction-lookups";
import { useCreateTransactionForm } from "./use-create-transaction-form";
import { useEditTransactionForm } from "./use-edit-transaction-form";
import { useScanReceipt } from "./use-scan-receipt";
import { useConvertTransfer } from "./use-convert-transfer";
import { useBulkSelect } from "./use-bulk-select";
import { useRecurringForm } from "@/features/recurring/hooks/use-recurring-form";
import type { Transaction } from "@/types";

/** View-model of the transactions page: list, filter, view mode, dialogs. */
export function useTransactionsPage() {
  const [searchParams] = useSearchParams();
  const initialAction = searchParams.get("action");

  const { data: transactions = [], isLoading } = useTransactions();
  const { wallets, goals } = useTransactionLookups();
  const deleteMutation = useDeleteTransaction();

  const { data: categories = [] } = useCategories();
  const txFilters = useTransactionFilters();
  const [viewMode, setViewMode] = useState<TransactionViewMode>(
    searchParams.get("view") === "calendar" ? "calendar" : "list"
  );

  const createForm = useCreateTransactionForm(wallets, goals, initialAction === "add");
  const scan = useScanReceipt(wallets, goals, initialAction === "scan");
  const editForm = useEditTransactionForm(wallets, goals);
  const recurringForm = useRecurringForm(wallets);
  const convert = useConvertTransfer(wallets, transactions);

  // These act on the saved transaction, so the edit dialog (and its unsaved changes) is closed first.
  const makeRecurring = (tx: Transaction) => {
    editForm.close();
    recurringForm.openFromTransaction(tx);
  };
  const convertToTransfer = (tx: Transaction) => {
    editForm.close();
    convert.open(tx);
  };
  const revertTransfer = async (tx: Transaction, as: "EXPENSE" | "INCOME") => {
    const error = await convert.revert(tx, as);
    if (error) editForm.setError(error);
    else editForm.close();
  };

  // The calendar picks its own month, so the date range only narrows the list.
  const filteredTransactions = filterTransactions(
    transactions,
    txFilters.filters,
    viewMode === "calendar" ? ALL_DATES : txFilters.range,
  );

  // Bulk edit acts on what the filters show (all of it, not only the rows loaded so far).
  const bulk = useBulkSelect(filteredTransactions);

  const run = useSingleFlight();

  const [deletingIds, setDeletingIds] = useState<string[]>([]);

  const deleteTransaction = (txId: string) =>
    run(async () => {
      setDeletingIds((ids) => [...ids, txId]);
      try {
        await deleteMutation.mutateAsync(txId);
        if (editForm.editingTx?.id === txId) editForm.close();
      } finally {
        setDeletingIds((ids) => ids.filter((id) => id !== txId));
      }
    }, txId);

  const infinite = useInfiniteList(filteredTransactions, 20, txFilters.key);

  return {
    transactions,
    filteredTransactions,
    infinite,
    isLoading,
    wallets,
    txFilters,
    categoryOptions: categoryOptions(transactions, categories.map((c) => c.name)),
    viewMode,
    setViewMode,
    createForm,
    scan,
    editForm,
    recurringForm,
    convert,
    bulk,
    makeRecurring,
    convertToTransfer,
    revertTransfer,
    deleteTransaction,
    isDeleting: (txId: string) =>
      deletingIds.includes(txId) || (deleteMutation.isPending && deletingIds.length === 0),
  };
}
