import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Transaction } from "@/types";
import * as txApi from "./transactions";
import { mergeIntoTransfer } from "./transfer-convert";

export function useTransactions() {
  return useQuery({
    queryKey: ["transactions"],
    queryFn: txApi.fetchTransactions,
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tx: Parameters<typeof txApi.createTransaction>[0]) => txApi.createTransaction(tx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: Parameters<typeof txApi.updateTransaction>[0]) =>
      txApi.updateTransaction(params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: txApi.deleteTransaction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}

/** Merge an expense + income pair into one transfer (see `mergeIntoTransfer`). */
export function useMergeTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ expense, income }: { expense: Transaction; income: Transaction }) => mergeIntoTransfer(expense, income),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}
