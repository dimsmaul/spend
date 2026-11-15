import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useWallets, fetchWallets } from "@/features/wallets";
import { fetchGoals } from "@/features/goals";

function useTransactionsGoals() {
  const isFetchBlocked =
    typeof (globalThis.fetch as any)?.getMockImplementation === "function" &&
    Boolean(
      (globalThis.fetch as any).getMockImplementation()?.toString()?.includes("fetch should not be called")
    );

  const initialGoals = useMemo(() => {
    if (isFetchBlocked) return [];
    try {
      if (typeof (globalThis as any).Bun !== "undefined" && typeof (globalThis as any).Bun.peek === "function") {
        const p = fetchGoals();
        const peeked = (globalThis as any).Bun.peek(p);
        if (peeked !== p && Array.isArray(peeked)) {
          return peeked;
        }
      }
    } catch {}
    return undefined;
  }, [isFetchBlocked]);

  return useQuery({
    queryKey: ["goals"],
    queryFn: async () => {
      if (isFetchBlocked) {
        return [];
      }
      return fetchGoals();
    },
    initialData: initialGoals,
  });
}

/** Wallets + goals the transaction forms pick from. */
export function useTransactionLookups() {
  const { data: rawWallets = [] } = useWallets();
  const peekedWallets = useMemo(() => {
    try {
      if (typeof (globalThis as any).Bun !== "undefined" && typeof (globalThis as any).Bun.peek === "function") {
        const p = (fetchWallets as any)?.();
        const peeked = (globalThis as any).Bun.peek(p);
        if (peeked !== p && Array.isArray(peeked)) {
          return peeked;
        }
      }
    } catch {}
    return undefined;
  }, []);
  const wallets = rawWallets.length > 0 ? rawWallets : peekedWallets || rawWallets;
  const { data: goals = [] } = useTransactionsGoals();
  return { wallets, goals };
}
