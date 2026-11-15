import { supabase } from "@/lib/supabase";

/** Throw a real Error from a Supabase/PostgREST error object (which is not an Error instance). */
export function fail(error: { message?: string } | null | undefined, fallback = "errors.unknown"): never {
  throw new Error(error?.message || fallback);
}

const NOT_FOUND_KEY = {
  wallets: "wallets.errors.notFound",
  goals: "goals.errors.notFound",
  budgets: "budget.errors.notFound",
} as const;

/**
 * Add `delta` to a numeric column using compare-and-swap, so concurrent
 * read-modify-write cycles never overwrite each other. Retries on conflict.
 * Returns the new value. Errors are thrown, never swallowed.
 * `min` clamps the stored result (used for budgets.spent_amount, which never goes below 0).
 */
export async function adjustNumeric(
  table: "wallets" | "goals" | "budgets",
  id: string,
  column: "balance" | "current_amount" | "spent_amount",
  delta: number,
  opts: { min?: number } = {}
): Promise<number> {
  // ponytail: up to 30 retries handles ~30 simultaneous writers on one row; use an RPC beyond that
  for (let attempt = 0; attempt < 30; attempt++) {
    const { data: row, error } = await supabase.from(table).select(column).eq("id", id).maybeSingle();
    if (error) fail(error);
    if (!row) throw new Error(NOT_FOUND_KEY[table]);

    const current = Number((row as Record<string, unknown>)[column]);
    let next = current + delta;
    if (opts.min !== undefined) next = Math.max(opts.min, next);
    const { data: updated, error: updErr } = await supabase
      .from(table)
      .update({ [column]: next, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq(column, current)
      .select("id");
    if (updErr) fail(updErr);
    if (Array.isArray(updated) && updated.length > 0) return next;
  }
  throw new Error("wallets.errors.concurrentUpdate");
}
