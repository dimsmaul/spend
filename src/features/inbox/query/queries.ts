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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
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
