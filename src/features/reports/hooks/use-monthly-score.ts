import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchBudgets } from "@/features/budgets/query/budgets";
import { addMonths, DEFAULT_CUTOFF, periodEnd, todayLocal } from "@/features/cutoff/query/cutoff-math";
import { useCutoff, useCurrentPeriod } from "@/features/cutoff/query/queries";
import { useDebts } from "@/features/debts";
import { useTransactions } from "@/features/transactions";
import { useWallets } from "@/features/wallets";
import { useInBase, useLatestRates } from "@/features/currency";
import { useI18n } from "@/i18n";
import { fetchScores, generateScore } from "../query/scores";
import { releasedPeriod, unratedPeriods, scoreFacts } from "./score-facts";

const KEY = ["financialScores"];

/** The stored scores, plus the rating of any recent released month that does not have one yet. */
export function useMonthlyScore() {
  const { locale } = useI18n();
  const client = useQueryClient();

  const cutoffQuery = useCutoff();
  const cutoff = cutoffQuery.data ?? DEFAULT_CUTOFF;
  const current = useCurrentPeriod();
  const due = releasedPeriod(current, cutoff, todayLocal());
  // The next score comes out on the last day of the month after the newest released one.
  const nextRelease = periodEnd(addMonths(due, 1), cutoff);

  const scores = useQuery({ queryKey: KEY, queryFn: fetchScores, retry: false });
  const transactions = useTransactions();
  const wallets = useWallets();
  const rates = useLatestRates();
  const inBase = useInBase();
  const debts = useDebts();

  // A score is kept for good, so it is only made when every figure has really arrived.
  const ready = [cutoffQuery, transactions, wallets, debts, rates].every((query) => query.isSuccess);
  const missing =
    ready && scores.data
      ? unratedPeriods(due, cutoff, transactions.data ?? [], scores.data.map((score) => score.period))
      : [];

  const generate = useMutation({
    mutationFn: async (periods: string[]) => {
      // One at a time, oldest first; each one shows up as soon as it is saved.
      for (const period of periods) {
        const facts = scoreFacts(period, cutoff, {
          transactions: transactions.data ?? [],
          wallets: (wallets.data ?? []).map((w) => ({ ...w, balance: inBase.balance(w) })),
          budgets: await fetchBudgets(period),
          debts: debts.data ?? [],
          currency: inBase.base,
        });
        if (!facts) continue;
        await generateScore(period, facts, locale);
        await client.invalidateQueries({ queryKey: KEY });
      }
    },
  });

  // Asked automatically once per visit; after a failure only the retry button asks again.
  const asked = useRef(false);
  const wanted = missing.join();
  const start = generate.mutate;
  useEffect(() => {
    if (!wanted || asked.current) return;
    asked.current = true;
    start(wanted.split(","));
  }, [wanted, start]);

  const error = (generate.error ?? scores.error) as Error | null;

  return {
    scores: scores.data ?? [],
    due,
    nextRelease,
    isLoading: scores.isLoading,
    isRating: generate.isPending,
    /** The month being rated right now. */
    rating: generate.isPending ? (missing[0] ?? null) : null,
    error: error?.message ?? null,
    retry: () => (scores.isError ? void scores.refetch() : generate.mutate(missing)),
  };
}
