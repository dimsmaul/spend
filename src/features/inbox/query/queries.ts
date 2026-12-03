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

export interface Approval {
  item: InboxItem;
  walletId: string;
  category: string;
  type?: TransactionType;
}

/** Approves one or many drafts in order; stops at the first failure. Caches refresh once, even after a partial run. */
export function useApproveInboxItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (approvals: Approval[]) => {
      for (const { item, walletId, category, type } of approvals) {
        await inboxApi.approveInboxItem(item, walletId, category, type);
      }
    },
    onSettled: () => {
      for (const key of ["inbox", "transactions", "wallets", "budgets", "goals"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

/** Discards one or many drafts in order; stops at the first failure. */
export function useDiscardInboxItems() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await inboxApi.discardInboxItem(id);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
}
