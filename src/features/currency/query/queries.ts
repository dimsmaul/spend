import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrencyStore } from "@/stores/currencyStore";
import { useProfile } from "@/features/profile/query/queries";
import * as currencyApi from "./currency";

export function useBaseCurrency() {
  return useQuery({ queryKey: ["baseCurrency"], queryFn: currencyApi.fetchBaseCurrency });
}

export function useSaveBaseCurrency() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: currencyApi.saveBaseCurrency,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["baseCurrency"] });
      queryClient.invalidateQueries({ queryKey: ["wallets"] });
    },
  });
}

/** Keeps formatCurrency in step with the saved base currency and this member's decimals setting. */
export function useCurrencySync(): void {
  const { data: base } = useBaseCurrency();
  const { data: profile } = useProfile();
  const set = useCurrencyStore((s) => s.set);
  const useDecimals = profile?.use_decimals ?? false;
  useEffect(() => {
    set({ base: base ?? currencyApi.DEFAULT_BASE, useDecimals });
  }, [base, useDecimals, set]);
}
