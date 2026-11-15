import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useInfiniteList } from "@/hooks/use-infinite-list";
import { useTransactions, useDeleteTransaction } from "../query/queries";
import type { TransactionFilter, TransactionViewMode } from "../types";
import { useTransactionLookups } from "./use-transaction-lookups";
import { useCreateTransactionForm } from "./use-create-transaction-form";
import { useEditTransactionForm } from "./use-edit-transaction-form";
import { useScanReceipt } from "./use-scan-receipt";

/** View-model of the transactions page: list, filter, view mode, dialogs. */
export function useTransactionsPage() {
  const [searchParams] = useSearchParams();
  const initialAction = searchParams.get("action");

  const { data: transactions = [], isLoading } = useTransactions();
  const { wallets, goals } = useTransactionLookups();
  const deleteMutation = useDeleteTransaction();

  const [filter, setFilter] = useState<TransactionFilter>("ALL");
  const [viewMode, setViewMode] = useState<TransactionViewMode>(
    searchParams.get("view") === "calendar" ? "calendar" : "list"
  );

  const createForm = useCreateTransactionForm(wallets, goals, initialAction === "add");
  const scan = useScanReceipt(wallets, goals, initialAction === "scan");
  const editForm = useEditTransactionForm(wallets, goals);

  // The bottom tab bar's camera button navigates here with a fresh `openScan` stamp, also when already on this page.
  const location = useLocation();
  const openScanStamp = (location.state as { openScan?: number } | null)?.openScan;
  const openScan = scan.open;
  useEffect(() => {
    if (openScanStamp) openScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new stamp re-opens it
  }, [openScanStamp]);

  const filteredTransactions = transactions.filter((t) => filter === "ALL" || t.type === filter);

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

  const infinite = useInfiniteList(filteredTransactions, 20, filter);

  return {
    transactions,
    filteredTransactions,
    infinite,
    isLoading,
    wallets,
    filter,
    setFilter,
    viewMode,
    setViewMode,
    createForm,
    scan,
    editForm,
    deleteTransaction,
    isDeleting: (txId: string) =>
      deletingIds.includes(txId) || (deleteMutation.isPending && deletingIds.length === 0),
  };
}
