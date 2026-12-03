import type { BcaStatement } from "../import/bca-statement";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as inboxApi from "./inbox";
import type { TransactionType } from "@/types";
import type { InboxItem } from "../types";

export function useInbox() {
  return useQuery({
    queryKey: ["inbox"],
    queryFn: inboxApi.fetchInbox,
  });
}

export function useCreateInboxItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: inboxApi.createInboxItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}

export function useImportStatement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ statement, walletId }: { statement: BcaStatement; walletId: string }) =>
      inboxApi.importStatement(statement, walletId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}

export function useApproveInboxItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      item,
      walletId,
      category,
      type,
    }: {
      item: InboxItem;
      walletId: string;
      category: string;
      type?: TransactionType;
    }) => inboxApi.approveInboxItem(item, walletId, category, type),
    onSuccess: () => invalidateApproved(queryClient),
  });
}

/** Many drafts at once, on the server. Caches refresh even after a failure: part of a batch may be in. */
export function useApproveInboxItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, fallbackWalletId }: { ids: string[]; fallbackWalletId: string | null }) =>
      inboxApi.approveInboxItems(ids, fallbackWalletId),
    onSettled: () => invalidateApproved(queryClient),
  });
}

function invalidateApproved(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ["inbox", "transactions", "wallets", "budgets", "goals"]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

export function useDiscardInboxItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: inboxApi.discardInboxItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}

export function useDiscardInboxItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: inboxApi.discardInboxItems,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}
