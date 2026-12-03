import { describe, expect, it } from "bun:test";
import { createHandler, MAX_IDS } from "./handler";

const env: Record<string, string> = { SUPABASE_URL: "https://project.example", SUPABASE_ANON_KEY: "anon" };

const W1 = "00000000-0000-4000-8000-000000000001";
const W2 = "00000000-0000-4000-8000-000000000002";
const id = (n: number) => `00000000-0000-4000-8000-1000000000${String(n).padStart(2, "0")}`;
const CAT = "00000000-0000-4000-8000-000000000c01";
const NOV = "00000000-0000-4000-8000-000000000b11";
const DEC = "00000000-0000-4000-8000-000000000b12";

function draft(n: number, amount: number, type: "INCOME" | "EXPENSE", extra: Record<string, unknown> = {}) {
  return { id: id(n), amount, category: "Kuliner", description: `d${n}`, date: "2026-11-10", wallet_id: W1, status: "PENDING", raw_data: { type }, ...extra };
}

/** Values of a PostgREST filter such as `eq.x` or `in.("a","b")`. */
function values(filter: string): string[] {
  if (filter.startsWith("eq.")) return [filter.slice(3)];
  return [...filter.slice(4, -1).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, "$1"));
}

/** A tiny in-memory PostgREST: eq/in filters, select, insert, update, delete. */
function setup(drafts: any[], options: { failInsert?: boolean } = {}) {
  const db: Record<string, any[]> = {
    transaction_inbox: drafts,
    transactions: [],
    wallets: [{ id: W1, balance: 1000 }, { id: W2, balance: 0 }],
    app_settings: [],
    categories: [{ id: CAT, name: "Kuliner" }],
    budget_categories: [{ budget_id: NOV, category_id: CAT }, { budget_id: DEC, category_id: CAT }],
    budgets: [{ id: NOV, period: "2026-11", spent_amount: 0 }, { id: DEC, period: "2026-12", spent_amount: 0 }],
  };
  const requests: string[] = [];
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/v1/user") return Response.json({ email: "a@example.com", email_confirmed_at: "2026-01-01" });
    const table = url.pathname.replace("/rest/v1/", "");
    const method = init.method ?? "GET";
    requests.push(`${method} ${table}`);
    const filters = [...url.searchParams].filter(([key]) => key !== "select");
    const match = (row: any) => filters.every(([key, filter]) => values(filter).includes(String(row[key])));
    const rows = db[table];
    if (method === "GET") return Response.json(rows.filter(match));
    if (method === "POST") {
      if (options.failInsert) return new Response(null, { status: 500 });
      const added = JSON.parse(init.body).map((row: any, i: number) => ({ id: `tx-${rows.length + i}`, ...row }));
      rows.push(...added);
      return Response.json(added, { status: 201 });
    }
    if (method === "PATCH") {
      const hit = rows.filter(match);
      for (const row of hit) Object.assign(row, JSON.parse(init.body));
      return Response.json(hit);
    }
    db[table] = rows.filter((row) => !match(row));
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  const handle = createHandler({ env: (name) => env[name], fetch: fakeFetch });
  const approve = async (body: unknown) => {
    const response = await handle(
      new Request("https://fn.example", { method: "POST", headers: { authorization: "Bearer t", apikey: "anon" }, body: JSON.stringify(body) }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { db, requests, approve };
}

describe("inbox-approve", () => {
  it("records every pending draft with one balance change per wallet and the budget of its month", async () => {
    const { db, requests, approve } = setup([
      draft(1, 500, "INCOME"),
      draft(2, 200, "EXPENSE"),
      draft(3, 50, "EXPENSE", { date: "2026-12-02" }),
      draft(4, 70, "EXPENSE", { wallet_id: W2 }),
      draft(5, 999, "EXPENSE", { status: "APPROVED" }),
    ]);
    const result = await approve({ ids: [1, 2, 3, 4, 5].map(id) });

    expect(result).toEqual({ status: 200, body: { approved: 4 } });
    expect(db.transactions.map((t) => [t.type, t.amount, t.wallet_id])).toEqual([
      ["INCOME", 500, W1], ["EXPENSE", 200, W1], ["EXPENSE", 50, W1], ["EXPENSE", 70, W2],
    ]);
    expect(db.wallets).toEqual([
      expect.objectContaining({ id: W1, balance: 1250 }),
      expect.objectContaining({ id: W2, balance: -70 }),
    ]);
    expect(db.budgets.map((b) => b.spent_amount)).toEqual([270, 50]);
    expect(db.transaction_inbox.map((d) => d.status)).toEqual(Array(5).fill("APPROVED"));
    // One insert for the batch, not one per draft.
    expect(requests.filter((r) => r === "POST transactions")).toHaveLength(1);
  });

  it("approves nothing the second time", async () => {
    const { db, approve } = setup([draft(1, 500, "INCOME")]);
    await approve({ ids: [id(1)] });
    expect(await approve({ ids: [id(1)] })).toEqual({ status: 200, body: { approved: 0 } });
    expect(db.transactions).toHaveLength(1);
    expect(db.wallets[0].balance).toBe(1500);
  });

  it("puts the drafts back to pending when the transactions cannot be saved", async () => {
    const { db, approve } = setup([draft(1, 500, "INCOME"), draft(2, 200, "EXPENSE")], { failInsert: true });
    expect(await approve({ ids: [id(1), id(2)] })).toEqual({ status: 500, body: { error: "failed" } });
    expect(db.transaction_inbox.map((d) => [d.status, d.posted_at])).toEqual([["PENDING", null], ["PENDING", null]]);
    expect(db.wallets[0].balance).toBe(1000);
  });

  it("uses the fallback wallet for drafts without one", async () => {
    const { db, approve } = setup([draft(1, 30, "EXPENSE", { wallet_id: null })]);
    await approve({ ids: [id(1)], fallbackWalletId: W2 });
    expect(db.transactions[0].wallet_id).toBe(W2);
    expect(db.wallets[1].balance).toBe(-30);
  });

  it("refuses bad input", async () => {
    const { approve } = setup([]);
    for (const body of [{}, { ids: [] }, { ids: ["1; drop"] }, { ids: Array(MAX_IDS + 1).fill(id(1)) }, { ids: [id(1)], fallbackWalletId: "x" }]) {
      expect((await approve(body)).status).toBe(400);
    }
  });
});
