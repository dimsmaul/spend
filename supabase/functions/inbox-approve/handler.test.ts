// The writes themselves are checked against Postgres by supabase/inbox-approve-check.sql.
// These tests cover what the edge function adds: input checks, budget months, and errors.
import { describe, expect, it } from "bun:test";
import { createHandler, MAX_IDS } from "./handler";

const env: Record<string, string> = { SUPABASE_URL: "https://project.example", SUPABASE_ANON_KEY: "anon" };
const W = "00000000-0000-4000-8000-000000000001";
const id = (n: number) => `00000000-0000-4000-8000-1000000000${String(n).padStart(2, "0")}`;

function setup(options: { drafts?: { id: string; date: string }[]; cutoff?: unknown; rpcStatus?: number; approved?: number } = {}) {
  const rpcCalls: any[] = [];
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/v1/user") return Response.json({ email: "a@example.com", email_confirmed_at: "2026-01-01" });
    if (url.pathname === "/rest/v1/transaction_inbox") return Response.json(options.drafts ?? []);
    if (url.pathname === "/rest/v1/app_settings") return Response.json(options.cutoff ? [{ value: options.cutoff }] : []);
    if (url.pathname === "/rest/v1/rpc/approve_inbox_items") {
      rpcCalls.push({ body: JSON.parse(init.body), authorization: init.headers.Authorization });
      if (options.rpcStatus) return new Response("{}", { status: options.rpcStatus });
      // A function returning a number answers with the bare number.
      return Response.json(options.approved ?? rpcCalls.at(-1).body.p_ids.length);
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  const handle = createHandler({ env: (name) => env[name], fetch: fakeFetch });
  const approve = async (body: unknown) => {
    const response = await handle(
      new Request("https://fn.example", { method: "POST", headers: { authorization: "Bearer user-token", apikey: "anon" }, body: JSON.stringify(body) }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { rpcCalls, approve };
}

describe("inbox-approve", () => {
  it("sends the pending drafts with their budget months to the database function, as the caller", async () => {
    // Periods start on the 25th: the 28th belongs to next month's budget.
    const { rpcCalls, approve } = setup({
      drafts: [{ id: id(1), date: "2026-11-10" }, { id: id(2), date: "2026-11-28" }],
      cutoff: { mode: "FIXED_DAY", day: 25, starts: {} },
    });
    expect(await approve({ ids: [id(1), id(2), id(3)], fallbackWalletId: W })).toEqual({ status: 200, body: { approved: 2 } });
    expect(rpcCalls).toEqual([{
      body: { p_ids: [id(1), id(2)], p_fallback_wallet: W, p_periods: { [id(1)]: "2026-11", [id(2)]: "2026-12" } },
      authorization: "Bearer user-token",
    }]);
  });

  it("uses calendar months when no cut-off is saved", async () => {
    const { rpcCalls, approve } = setup({ drafts: [{ id: id(1), date: "2026-11-28" }] });
    await approve({ ids: [id(1)] });
    expect(rpcCalls[0].body).toEqual({ p_ids: [id(1)], p_fallback_wallet: null, p_periods: { [id(1)]: "2026-11" } });
  });

  it("approves nothing, without calling the database function, when no draft is pending", async () => {
    const { rpcCalls, approve } = setup({ drafts: [] });
    expect(await approve({ ids: [id(1)] })).toEqual({ status: 200, body: { approved: 0 } });
    expect(rpcCalls).toHaveLength(0);
  });

  it("reports a failure when the database function refuses the batch", async () => {
    const { approve } = setup({ drafts: [{ id: id(1), date: "2026-11-10" }], rpcStatus: 409 });
    expect(await approve({ ids: [id(1)] })).toEqual({ status: 500, body: { error: "failed" } });
  });

  it("refuses bad input", async () => {
    const { approve } = setup();
    for (const body of [{}, { ids: [] }, { ids: ["1; drop"] }, { ids: Array(MAX_IDS + 1).fill(id(1)) }, { ids: [id(1)], fallbackWalletId: "x" }]) {
      expect((await approve(body)).status).toBe(400);
    }
  });
});
