import { describe, expect, it } from "bun:test";
import { createHandler } from "./handler";

const TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER = "11111111-1111-1111-1111-111111111111";
const ENTRY = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const CASH = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SALES = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const ALL = [
  "finance.accounts.read", "finance.accounts.manage", "finance.periods.manage", "finance.journals.read",
  "finance.journals.manage", "finance.reports.read",
];

interface Call { method: string; url: URL; body: any; headers: Record<string, string> }

/** `db` answers PostgREST/RPC calls by "METHOD path" (e.g. "GET journal_entries", "POST rpc/post_journal"). */
function setup(opts: { access?: Response | (() => Response); permissions?: string[]; db?: Record<string, any>; env?: Record<string, string> } = {}) {
  const env: Record<string, string> = {
    TENANT_SERVICE_URL: "https://tenant.example/functions/v1/tenant",
    SUPABASE_URL: "https://finance.example",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
    ...opts.env,
  };
  const calls: Call[] = [];
  let accessCalls = 0;
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    if (url.origin === "https://tenant.example") {
      accessCalls++;
      expect(url.pathname).toBe(`/functions/v1/tenant/tenants/${TENANT}/access`);
      expect(headers.authorization).toBe("Bearer user-token");
      const given = opts.access;
      if (typeof given === "function") return given();
      return given ?? Response.json({ tenant_id: TENANT, user_id: USER, email: "a@b.id", role: { id: "r", name: "Owner", is_system: true }, permissions: opts.permissions ?? ALL });
    }
    const call = { method: init.method ?? "GET", url, body: init.body ? JSON.parse(init.body) : undefined, headers };
    calls.push(call);
    expect(headers.apikey).toBe("service-key");
    const path = url.pathname.replace("/rest/v1/", "");
    const answer = opts.db?.[`${call.method} ${path}`];
    const value = typeof answer === "function" ? answer(call) : answer;
    if (value instanceof Response) return value;
    return new Response(value === undefined ? "[]" : JSON.stringify(value), {
      status: 200,
      headers: { "content-range": `0-0/${Array.isArray(value) ? value.length : 0}` },
    });
  }) as typeof fetch;
  const handle = createHandler({ env: (n) => env[n], fetch: fakeFetch });
  const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { authorization: "Bearer user-token" }) => {
    const response = await handle(
      new Request(`https://finance.example/functions/v1/finance/tenants/${TENANT}${path}`, {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
  };
  return { send, calls, accessCalls: () => accessCalls };
}

describe("finance handler: gate", () => {
  it("answers preflight with CORS", async () => {
    const { send } = setup();
    const r = await send("OPTIONS", "/accounts");
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-methods")).toContain("PATCH");
  });

  it("is disabled without TENANT_SERVICE_URL", async () => {
    const { send, calls } = setup({ env: { TENANT_SERVICE_URL: "" } });
    expect(await send("GET", "/accounts")).toMatchObject({ status: 503, body: { error: "finance_disabled" } });
    expect(calls).toEqual([]);
  });

  it("passes 401 and 403 from the tenant service through", async () => {
    expect(await setup({ access: Response.json({ error: "not_signed_in" }, { status: 401 }) }).send("GET", "/accounts"))
      .toMatchObject({ status: 401, body: { error: "not_signed_in" } });
    expect(await setup({ access: Response.json({ error: "forbidden" }, { status: 403 }) }).send("GET", "/accounts"))
      .toMatchObject({ status: 403, body: { error: "forbidden" } });
    expect(await setup().send("GET", "/accounts", undefined, {})).toMatchObject({ status: 401, body: { error: "not_signed_in" } });
  });

  it("answers 502 when the tenant service fails", async () => {
    expect((await setup({ access: new Response("x", { status: 500 }) }).send("GET", "/accounts")).status).toBe(502);
    expect((await setup({ access: () => { throw new Error("down"); } }).send("GET", "/accounts")).status).toBe(502);
  });

  it("refuses a missing permission without touching the database", async () => {
    const { send, calls } = setup({ permissions: ["finance.accounts.read"] });
    expect(await send("POST", "/accounts", { code: "1", name: "x", type: "ASSET" })).toMatchObject({ status: 403, body: { error: "forbidden" } });
    expect(calls).toEqual([]);
  });

  it("answers 404 for unknown paths (before asking for access) and 405 for a wrong method", async () => {
    const { send, accessCalls } = setup();
    expect(await send("GET", "/nope")).toMatchObject({ status: 404, body: { error: "not_found" } });
    expect(await send("PUT", "/accounts")).toMatchObject({ status: 405, body: { error: "method_not_allowed" } });
    expect(accessCalls()).toBe(0);
  });

  it("rejects a bad JSON body", async () => {
    const response = await createHandler({ env: (n) => ({ TENANT_SERVICE_URL: "https://tenant.example/functions/v1/tenant", SUPABASE_URL: "https://finance.example", SUPABASE_SERVICE_ROLE_KEY: "service-key" } as any)[n], fetch: (async () =>
      Response.json({ permissions: ALL })) as any })(
      new Request(`https://finance.example/functions/v1/finance/tenants/${TENANT}/accounts`, { method: "POST", headers: { authorization: "x" }, body: "{oops" }),
    );
    expect(response.status).toBe(400);
  });
});

describe("finance handler: error mapping", () => {
  const error = (code: string, message: string, status = 400) => Response.json({ code, message }, { status });

  it("maps SQL error messages to codes and statuses", async () => {
    const cases: [string, number][] = [
      ["journal_unbalanced", 400], ["journal_too_few_lines", 400], ["account_inactive", 400],
      ["period_closed", 409], ["not_draft", 409], ["fiscal_year_overlap", 409], ["not_found", 404],
    ];
    for (const [message, status] of cases) {
      const { send } = setup({
        db: {
          "GET journal_entries": [{ id: ENTRY, source_type: "MANUAL", status: "DRAFT" }],
          "POST rpc/post_journal": error("P0001", message),
        },
      });
      expect(await send("POST", `/journals/${ENTRY}/post`)).toMatchObject({ status, body: { error: message } });
    }
  });

  it("hides unknown database errors", async () => {
    const { send } = setup({ db: { "GET accounts": error("XX000", "secret internals", 500) } });
    expect(await send("GET", "/accounts")).toMatchObject({ status: 500, body: { error: "internal_error" } });
  });

  it("maps an in-use account to account_in_use", async () => {
    const { send } = setup({ db: { "DELETE accounts": error("23503", "violates foreign key", 409) } });
    expect(await send("DELETE", `/accounts/${CASH}`)).toMatchObject({ status: 409, body: { error: "account_in_use" } });
  });

  it("maps a unique violation to duplicate", async () => {
    const { send } = setup({ db: { "POST accounts": error("23505", "duplicate key", 409) } });
    expect(await send("POST", "/accounts", { code: "1-1", name: "x", type: "ASSET" })).toMatchObject({ status: 409, body: { error: "duplicate" } });
  });
});

describe("finance handler: ledger", () => {
  it("runs setup and returns the settings, scoped to the tenant", async () => {
    const { send, calls } = setup({ db: { "GET finance_settings": [{ tenant_id: TENANT, ar_account_id: CASH }] } });
    const r = await send("POST", "/setup");
    expect(r).toMatchObject({ status: 200, body: { tenant_id: TENANT } });
    expect(calls[0]).toMatchObject({ method: "POST", body: { p_tenant: TENANT } });
    expect(calls[0].url.pathname).toBe("/rest/v1/rpc/seed_chart_of_accounts");
    expect(calls[1].url.searchParams.get("tenant_id")).toBe(`eq.${TENANT}`);
  });

  it("lists accounts with filters", async () => {
    const { send, calls } = setup({ db: { "GET accounts": [{ id: CASH, code: "1-1100" }] } });
    const r = await send("GET", "/accounts?type=ASSET&active=true");
    expect(r.body).toEqual({ items: [{ id: CASH, code: "1-1100" }], total: 1 });
    expect(calls[0].url.searchParams.get("type")).toBe("eq.ASSET");
    expect(calls[0].url.searchParams.get("is_active")).toBe("eq.true");
    expect((await send("GET", "/accounts?type=NOPE")).status).toBe(400);
  });

  it("creates an account with the tenant filled in", async () => {
    const { send, calls } = setup({ db: { "POST accounts": [{ id: CASH }] } });
    const r = await send("POST", "/accounts", { code: " 1-9999 ", name: "Test", type: "ASSET" });
    expect(r).toMatchObject({ status: 201, body: { id: CASH } });
    expect(calls[0].body).toMatchObject({ tenant_id: TENANT, code: "1-9999", name: "Test", type: "ASSET", parent_id: null });
    expect((await send("POST", "/accounts", { code: "1", name: "x", type: "WRONG" })).status).toBe(400);
  });

  it("updates settings only after checking the accounts belong to the tenant", async () => {
    const mapped = setup({ db: { "GET accounts": [{ id: CASH }], "POST finance_settings": [{ tenant_id: TENANT, ar_account_id: CASH }] } });
    expect(await mapped.send("PATCH", "/settings", { ar_account_id: CASH })).toMatchObject({ status: 200, body: { ar_account_id: CASH } });
    const foreign = setup({ db: { "GET accounts": [] } });
    expect(await foreign.send("PATCH", "/settings", { ar_account_id: CASH })).toMatchObject({ status: 400, body: { error: "account_not_found" } });
    expect(foreign.calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("creates and lists fiscal years, validating dates", async () => {
    const { send, calls } = setup({ db: { "POST fiscal_years": [{ id: ENTRY }], "GET fiscal_years": [{ id: ENTRY }] } });
    expect(await send("POST", "/fiscal-years", { name: "FY 2026", start_date: "2026-01-01", end_date: "2026-12-31" })).toMatchObject({ status: 201 });
    expect(calls[0].body).toMatchObject({ tenant_id: TENANT, name: "FY 2026" });
    expect((await send("POST", "/fiscal-years", { name: "x", start_date: "2026-02-30", end_date: "2026-12-31" })).body).toEqual({ error: "invalid_date" });
    expect((await send("POST", "/fiscal-years", { name: "x", start_date: "2026-12-31", end_date: "2026-01-01" })).status).toBe(400);
    expect((await send("GET", "/fiscal-years")).body).toEqual({ items: [{ id: ENTRY }], total: 1 });
  });

  it("lists journals with pagination", async () => {
    const { send, calls } = setup({ db: { "GET journal_entries": Response.json([{ id: ENTRY }], { headers: { "content-range": "50-50/120" } }) } });
    const r = await send("GET", "/journals?from=2026-01-01&to=2026-01-31&status=POSTED&page=2&page_size=50");
    expect(r.body).toEqual({ items: [{ id: ENTRY }], total: 120 });
    const p = calls[0].url.searchParams;
    expect(p.getAll("date")).toEqual(["gte.2026-01-01", "lte.2026-01-31"]);
    expect(p.get("status")).toBe("eq.POSTED");
    expect(p.get("limit")).toBe("50");
    expect(p.get("offset")).toBe("50");
    expect(calls[0].headers.prefer).toBe("count=exact");
  });

  it("creates a draft journal through the SQL function", async () => {
    const { send, calls } = setup({
      db: {
        "GET accounts": [{ id: CASH }, { id: SALES }],
        "POST rpc/create_draft_journal": ENTRY,
        "GET journal_entries": [{ id: ENTRY, status: "DRAFT" }],
        "GET journal_lines": [{ line_no: 1 }],
      },
    });
    const r = await send("POST", "/journals", {
      date: "2026-03-01", memo: "Setoran",
      lines: [{ account_id: CASH, debit: 1000 }, { account_id: SALES, credit: 1000, memo: "x" }],
    });
    expect(r).toMatchObject({ status: 201, body: { id: ENTRY, status: "DRAFT", lines: [{ line_no: 1 }] } });
    const rpc = calls.find((c) => c.url.pathname.endsWith("rpc/create_draft_journal"))!;
    expect(rpc.body).toMatchObject({ p_tenant: TENANT, p_date: "2026-03-01", p_source_type: "MANUAL", p_user: USER });
    expect(rpc.body.p_lines).toEqual([
      { account_id: CASH, debit: 1000, credit: 0, memo: null },
      { account_id: SALES, debit: 0, credit: 1000, memo: "x" },
    ]);
  });

  it("validates journal input", async () => {
    const { send, calls } = setup();
    const line = (debit: number, credit: number) => ({ account_id: CASH, debit, credit });
    const create = (lines: unknown, date = "2026-03-01") => send("POST", "/journals", { date, lines });
    expect((await create([line(1, 0)])).body).toEqual({ error: "journal_too_few_lines" });
    expect((await create([line(1, 1), line(0, 1)])).body).toEqual({ error: "invalid_line" });
    expect((await create([line(0, 0), line(0, 1)])).body).toEqual({ error: "invalid_line" });
    expect((await create([line(-1, 0), line(0, 1)])).body).toEqual({ error: "invalid_amount" });
    expect((await create([line(1.234, 0), line(0, 1)])).body).toEqual({ error: "invalid_amount" });
    expect((await create([{ account_id: "nope", debit: 1 }, line(0, 1)])).body).toEqual({ error: "invalid_input" });
    expect((await create([line(1, 0), line(0, 1)], "2026-13-01")).body).toEqual({ error: "invalid_date" });
    expect((await create("x")).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("only edits and deletes MANUAL drafts", async () => {
    const entry = (status: string, source_type = "MANUAL") => ({ "GET journal_entries": [{ id: ENTRY, status, source_type, date: "2026-03-01", memo: null }] });
    expect(await setup({ db: entry("POSTED") }).send("PATCH", `/journals/${ENTRY}`, { memo: "x" })).toMatchObject({ status: 409, body: { error: "not_draft" } });
    expect(await setup({ db: entry("DRAFT", "INVOICE") }).send("DELETE", `/journals/${ENTRY}`)).toMatchObject({ status: 409, body: { error: "not_manual" } });
    expect(await setup({ db: entry("POSTED") }).send("DELETE", `/journals/${ENTRY}`)).toMatchObject({ status: 409, body: { error: "not_draft" } });
    const ok = setup({ db: entry("DRAFT") });
    expect(await ok.send("DELETE", `/journals/${ENTRY}`)).toMatchObject({ status: 200, body: { ok: true } });
    expect(await setup({ db: { "GET journal_entries": [] } }).send("GET", `/journals/${ENTRY}`)).toMatchObject({ status: 404 });
  });

  it("posts and voids", async () => {
    const posted = setup({ db: { "GET journal_entries": [{ id: ENTRY, source_type: "MANUAL", status: "POSTED" }], "GET journal_lines": [] } });
    expect((await posted.send("POST", `/journals/${ENTRY}/post`)).status).toBe(200);
    expect(posted.calls.find((c) => c.url.pathname.endsWith("rpc/post_journal"))!.body).toEqual({ p_entry_id: ENTRY, p_user: USER });

    const voided = setup({ db: { "GET journal_entries": [{ id: ENTRY, source_type: "MANUAL", status: "POSTED" }], "POST rpc/reverse_journal": SALES } });
    expect(await voided.send("POST", `/journals/${ENTRY}/void`, { date: "2026-03-05" })).toMatchObject({ status: 200, body: { id: ENTRY, status: "VOID", reversal_id: SALES } });
    expect((await voided.send("POST", `/journals/${ENTRY}/void`, {})).body).toEqual({ error: "invalid_date" });
    const invoice = setup({ db: { "GET journal_entries": [{ id: ENTRY, source_type: "INVOICE", status: "POSTED" }] } });
    expect((await invoice.send("POST", `/journals/${ENTRY}/void`, { date: "2026-03-05" })).body).toEqual({ error: "not_manual" });
  });

  it("returns the trial balance", async () => {
    const row = { account_id: CASH, code: "1-1100", name: "Kas", type: "ASSET", opening: 0, debit: 10, credit: 4, closing: 6 };
    const { send, calls } = setup({ db: { "POST rpc/report_trial_balance": [row] } });
    const r = await send("GET", "/reports/trial-balance?from=2026-01-01&to=2026-01-31");
    expect(r.body).toEqual({ items: [{ account: { id: CASH, code: "1-1100", name: "Kas", type: "ASSET" }, opening: 0, debit: 10, credit: 4, closing: 6 }] });
    expect(calls[0].body).toEqual({ p_tenant: TENANT, p_from: "2026-01-01", p_to: "2026-01-31" });
    expect((await send("GET", "/reports/trial-balance?from=2026-02-01&to=2026-01-31")).status).toBe(400);
    expect((await send("GET", "/reports/trial-balance")).status).toBe(400);
  });

  it("builds the balance sheet and profit and loss from the trial balance", async () => {
    const r = (code: string, type: string, debit: number, credit: number) => ({
      account_id: code, code, name: code, type, opening: 0, debit, credit, closing: debit - credit,
    });
    const rows = [r("1-1100", "ASSET", 1500, 0), r("2-1100", "LIABILITY", 0, 300), r("3-1000", "EQUITY", 0, 1000), r("4-1000", "REVENUE", 0, 700), r("6-1000", "EXPENSE", 500, 0)];
    const { send } = setup({ db: { "POST rpc/report_trial_balance": rows } });
    const bs = (await send("GET", "/reports/balance-sheet?as_of=2026-12-31")).body;
    expect(bs.assets.total).toBe(1500);
    expect(bs.liabilities.total).toBe(300);
    expect(bs.equity).toMatchObject({ current_profit: 200, total: 1200 });
    expect(bs.assets.total).toBe(bs.liabilities.total + bs.equity.total);
    const pl = (await send("GET", "/reports/profit-loss?from=2026-01-01&to=2026-12-31")).body;
    expect(pl).toMatchObject({ revenue: { total: 700 }, expense: { total: 500 }, net: 200 });
  });

  it("balance sheet splits profit at the fiscal year start, across two years", async () => {
    // 2025: revenue 1000, expense 400 (profit 600). 2026 to date: revenue 700, expense 500 (profit 200).
    // Capital 1000 + retained-earnings account 100; liabilities 300; assets = 2200.
    const r = (code: string, type: string, opening: number, closing: number) => ({
      account_id: code, code, name: code, type, opening, debit: 0, credit: 0, closing,
    });
    const rows = [
      r("1-1100", "ASSET", 1700, 2200), r("2-1100", "LIABILITY", -300, -300), r("3-1000", "EQUITY", -1000, -1000),
      r("3-2000", "EQUITY", -100, -100), r("4-1000", "REVENUE", -1000, -1700), r("6-1000", "EXPENSE", 400, 900),
    ];
    const fy = setup({ db: { "POST rpc/report_trial_balance": rows, "GET fiscal_years": [{ start_date: "2026-04-01" }] } });
    const bs = (await fy.send("GET", "/reports/balance-sheet?as_of=2026-12-31")).body;
    expect(bs.equity).toMatchObject({ retained_profit: 600, current_profit: 200, current_profit_from: "2026-04-01", total: 1900 });
    expect(bs.equity.items.map((i: any) => i.balance)).toEqual([1000, 100]);
    expect(bs.assets.total).toBe(bs.liabilities.total + bs.equity.total);
    const rpc = fy.calls.find((c) => c.url.pathname.endsWith("report_trial_balance"))!;
    expect(rpc.body).toEqual({ p_tenant: TENANT, p_from: "2026-04-01", p_to: "2026-12-31" });
    const lookup = fy.calls.find((c) => c.url.pathname.endsWith("fiscal_years"))!;
    expect(lookup.url.searchParams.get("start_date")).toBe("lte.2026-12-31");
    expect(lookup.url.searchParams.get("end_date")).toBe("gte.2026-12-31");

    // no fiscal year covers as_of: calendar year
    const none = setup({ db: { "POST rpc/report_trial_balance": rows } });
    const bs2 = (await none.send("GET", "/reports/balance-sheet?as_of=2026-12-31")).body;
    expect(bs2.equity).toMatchObject({ current_profit_from: "2026-01-01", retained_profit: 600, current_profit: 200 });
    expect(none.calls.find((c) => c.url.pathname.endsWith("report_trial_balance"))!.body.p_from).toBe("2026-01-01");
  });

  it("refuses a type change on an account with journal lines, and parent cycles at any depth", async () => {
    const A = CASH, B = SALES, C = ENTRY;
    const used = setup({ db: { "GET accounts": [{ type: "ASSET" }], "GET journal_lines": [{ id: ENTRY }] } });
    expect(await used.send("PATCH", `/accounts/${A}`, { type: "EXPENSE" })).toMatchObject({ status: 409, body: { error: "account_in_use" } });
    const same = setup({ db: { "GET accounts": [{ type: "ASSET" }], "PATCH accounts": [{ id: A }], "GET journal_lines": [{ id: ENTRY }] } });
    expect((await same.send("PATCH", `/accounts/${A}`, { type: "ASSET" })).status).toBe(200);
    const unused = setup({ db: { "GET accounts": [{ type: "ASSET" }], "PATCH accounts": [{ id: A }] } });
    expect((await unused.send("PATCH", `/accounts/${A}`, { type: "EXPENSE" })).status).toBe(200);

    // C -> B -> A: making A a child of C closes a loop
    const parents: Record<string, string | null> = { [C]: B, [B]: A, [A]: null };
    const db = { "GET accounts": (call: Call) => {
      const id = call.url.searchParams.get("id")!.replace(/^(eq|in)\.\(?|\)$/g, ""); // eq.<id> or in.(<id>)
      return id in parents ? [{ id, parent_id: parents[id] }] : [];
    } };
    expect(await setup({ db }).send("PATCH", `/accounts/${A}`, { parent_id: C })).toMatchObject({ status: 400, body: { error: "invalid_parent" } });
    expect(await setup({ db }).send("PATCH", `/accounts/${A}`, { parent_id: A })).toMatchObject({ status: 400, body: { error: "invalid_parent" } });
    expect((await setup({ db: { ...db, "PATCH accounts": [{ id: C }] } }).send("PATCH", `/accounts/${C}`, { parent_id: A })).status).toBe(200);
  });

  it("rejects amounts beyond numeric(18,2) and maps SQLSTATE 22003", async () => {
    const line = (amount: number) => ({ date: "2026-03-01", lines: [{ account_id: CASH, debit: amount }, { account_id: SALES, credit: amount }] });
    expect(await setup().send("POST", "/journals", line(1e16))).toMatchObject({ status: 400, body: { error: "invalid_amount" } });
    expect(await setup().send("POST", "/journals", line(1e20))).toMatchObject({ status: 400, body: { error: "invalid_amount" } });
    const overflow = setup({ db: { "GET accounts": [{ id: CASH }, { id: SALES }], "POST rpc/create_draft_journal": Response.json({ code: "22003", message: "numeric field overflow" }, { status: 400 }) } });
    expect(await overflow.send("POST", "/journals", line(5))).toMatchObject({ status: 400, body: { error: "invalid_amount" } });
  });

  it("returns the general ledger", async () => {
    const { send } = setup({
      db: { "GET accounts": [{ id: CASH, code: "1-1100" }], "POST rpc/report_general_ledger": { opening: 5, items: [{ balance: 15 }] } },
    });
    const r = await send("GET", `/reports/general-ledger?account_id=${CASH}&from=2026-01-01&to=2026-12-31`);
    expect(r.body).toMatchObject({ account: { id: CASH }, opening: 5, items: [{ balance: 15 }] });
    expect((await send("GET", "/reports/general-ledger?account_id=x&from=2026-01-01&to=2026-12-31")).status).toBe(400);
  });
});
