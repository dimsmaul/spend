import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrencyStore } from "@/stores/currencyStore";
import { useProfile } from "@/features/profile/query/queries";
import * as currencyApi from "./currency";
import { toBase } from "../money";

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

export function useLatestRates() {
  return useQuery({ queryKey: ["latestRates"], queryFn: currencyApi.fetchLatestRates, staleTime: 60 * 60 * 1000 });
}

/**
 * Wallet balances in the base currency at today's rate, for totals and net worth.
 * A wallet whose currency has no rate yet counts as 0.
 */
export function useInBase() {
  const base = useCurrencyStore((s) => s.base);
  const { data: rates = {} } = useLatestRates();
  return {
    base,
    rates,
    balance: (w: { balance: number; currency?: string }) => toBase(w.balance, w.currency || base, base, rates) ?? 0,
  };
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
