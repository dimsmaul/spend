import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as walletsApi from "./wallets";

export function useWallets() {
  return useQuery({
    queryKey: ["wallets"],
    queryFn: walletsApi.fetchWallets,
  });
}

export function useCreateWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: walletsApi.createWallet,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
    },
  });
}

export function useTransferWallets() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: walletsApi.transferBetweenWallets,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}

export function useUpdateWalletGoals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ walletId, goalIds }: { walletId: string; goalIds: string[] }) =>
      walletsApi.updateWalletGoals(walletId, goalIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["goals"] });
    },
  });
}

export function useWallet(id?: string) {
  return useQuery({
    queryKey: ["wallet", id],
    queryFn: () => (id ? walletsApi.fetchWalletById(id) : null),
    enabled: !!id,
  });
}

export function useUpdateWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      wallet,
    }: {
      id: string;
      wallet: Parameters<typeof walletsApi.updateWallet>[1];
    }) => walletsApi.updateWallet(id, wallet),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

export function useDeleteWallet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: walletsApi.deleteWallet,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}
