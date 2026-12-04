import { spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import { deleteTransaction, updateTransaction } from "../query/transactions";

/**
 * For tests: stands in for the bulk_edit_transactions database function (supabase/bulk-edit.sql,
 * proved on Postgres by bulk-edit-check.sql) on top of the in-memory fake Supabase. Each change goes
 * through the app's own single-row functions, so fake balances and goals move the same way.
 * Call it in a test (or beforeEach); setup.ts restores the spy after each test.
 * Returns a counter of rpc calls.
 */
export function fakeBulkRpc() {
  const calls = { count: 0 };
  spyOn(supabase, "rpc").mockImplementation((async (fn: string, args: { p_changes: any[] }) => {
    calls.count += 1;
    if (fn !== "bulk_edit_transactions") throw new Error(`unexpected rpc ${fn}`);
    for (const c of args.p_changes) {
      if (c.op === "delete") await deleteTransaction(c.id);
      else await updateTransaction({ id: c.id, ...c.set });
    }
    return { data: args.p_changes.length, error: null };
  }) as any);
  return calls;
}
