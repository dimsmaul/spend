import type { QueryClient } from "@tanstack/react-query";
import { runDueRecurringRules, type RecurringRunResult } from "../query/recurring";

type Listener = (result: RecurringRunResult | { fatal: string }) => void;

const listeners = new Set<Listener>();
let inflight: Promise<RecurringRunResult | null> | null = null;

const REFRESH_KEYS = ["wallets", "wallet", "transactions", "goals", "recurring", "budgets"];

/** Subscribe to the outcome of every run (used by the single notice in the app layout). */
export function onRecurringRun(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Run all due recurring rules once, then refresh the affected queries.
 * Concurrent callers (layout + page mounting together, React StrictMode) share one in-flight run;
 * across tabs the database compare-and-swap in runDueRecurringRules keeps it idempotent.
 */
export function runRecurringAndRefresh(
  queryClient: QueryClient,
  /** A catch-up on returning to the tab: a failed run (offline after sleep) says nothing, as on mobile. */
  { quietOnFailure = false } = {},
): Promise<RecurringRunResult | null> {
  if (inflight) return inflight;
  inflight = runDueRecurringRules()
    .then(async (result) => {
      await Promise.all(REFRESH_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      listeners.forEach((l) => l(result));
      return result;
    })
    .catch((err: unknown) => {
      if (!quietOnFailure) listeners.forEach((l) => l({ fatal: err instanceof Error ? err.message : "common.somethingWrong" }));
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
