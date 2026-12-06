import { describe, expect, it } from "bun:test";
import { createHandler } from "./handler";

const TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER = "11111111-1111-1111-1111-111111111111";
const DOC = "dddddddd-dddd-dddd-dddd-dddddddddddd";
const CONTACT = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SALES = "55555555-5555-5555-5555-555555555555";
const CASH = "66666666-6666-6666-6666-666666666666";
const PAY = "77777777-7777-7777-7777-777777777777";
const ALL = [
  "finance.contacts.read", "finance.contacts.manage", "finance.invoices.read", "finance.invoices.manage",
  "finance.bills.read", "finance.bills.manage", "finance.payments.manage",
];

interface Call { method: string; url: URL; body: any }

function setup(opts: { permissions?: string[]; db?: Record<string, any> } = {}) {
  const calls: Call[] = [];
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    if (url.origin === "https://tenant.example") {
      return Response.json({ tenant_id: TENANT, user_id: USER, email: "a@b.id", role: { id: "r", name: "x", is_system: false }, permissions: opts.permissions ?? ALL });
    }
    const call = { method: init.method ?? "GET", url, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const answer = opts.db?.[`${call.method} ${url.pathname.replace("/rest/v1/", "")}`];
    const value = typeof answer === "function" ? answer(call) : answer;
    if (value instanceof Response) return value;
    return new Response(value === undefined ? "[]" : JSON.stringify(value), {
      status: 200,
      headers: { "content-range": `0-0/${Array.isArray(value) ? value.length : 0}` },
    });
  }) as typeof fetch;
  const handle = createHandler({
    env: (n) => ({ TENANT_SERVICE_URL: "https://tenant.example/functions/v1/tenant", SUPABASE_URL: "https://finance.example", SUPABASE_SERVICE_ROLE_KEY: "k" } as any)[n],
    fetch: fakeFetch,
  });
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await handle(
      new Request(`https://finance.example/functions/v1/finance/tenants/${TENANT}${path}`, {
        method,
        headers: { "content-type": "application/json", authorization: "Bearer t" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  return { send, calls };
}

const draftBody = (extra: object = {}) => ({
  contact_id: CONTACT, date: "2026-03-10", due_date: "2026-04-10", ppn_mode: "DPP_NILAI_LAIN", wht_type: "PPH23", wht_rate: 0.02,
  memo: "m", lines: [{ description: "Jasa", qty: 1, unit_price: 1000000, account_id: SALES }], ...extra,
});
const customer = { id: CONTACT, kind: "CUSTOMER", name: "PT A" };
const base = (extra: Record<string, any> = {}) => ({
  "GET contacts": [customer],
  "GET accounts": [{ id: SALES, is_active: true }],
  ...extra,
});
const draftRow = { id: DOC, status: "DRAFT", contact_id: CONTACT, date: "2026-03-10", due_date: "2026-04-10", ppn_mode: "NONE", wht_type: "NONE", wht_rate: 0, memo: null };

describe("documents: permissions", () => {
  it("refuses each action without its permission and never touches the database", async () => {
    const cases: [string, string, string, unknown?][] = [
      ["GET", "/contacts", "finance.contacts.read"],
      ["POST", "/contacts", "finance.contacts.manage", { kind: "CUSTOMER", name: "x" }],
      ["DELETE", `/contacts/${CONTACT}`, "finance.contacts.manage"],
      ["GET", "/invoices", "finance.invoices.read"],
      ["POST", "/invoices", "finance.invoices.manage", draftBody()],
      ["POST", `/invoices/${DOC}/post`, "finance.invoices.manage"],
      ["POST", `/invoices/${DOC}/payments`, "finance.payments.manage", { date: "2026-03-20", amount: 1, cash_account_id: CASH }],
      ["POST", `/invoices/${DOC}/payments/${PAY}/void`, "finance.payments.manage", { date: "2026-03-20" }],
      ["POST", `/bills/${DOC}/payments/${PAY}/void`, "finance.payments.manage", { date: "2026-03-20" }],
      ["GET", "/bills", "finance.bills.read"],
      ["POST", `/bills/${DOC}/void`, "finance.bills.manage", { date: "2026-03-20" }],
      ["POST", `/bills/${DOC}/payments`, "finance.payments.manage", { date: "2026-03-20", amount: 1, cash_account_id: CASH }],
    ];
    for (const [method, path, permission, body] of cases) {
      const { send, calls } = setup({ permissions: ALL.filter((p) => p !== permission) });
      expect(await send(method, path, body)).toMatchObject({ status: 403, body: { error: "forbidden" } });
      expect(calls).toEqual([]);
    }
  });
});

describe("documents: contacts", () => {
  it("creates a contact and validates input", async () => {
    const { send, calls } = setup({ db: { "POST contacts": [{ id: CONTACT, kind: "VENDOR", name: "CV B" }] } });
    expect(await send("POST", "/contacts", { kind: "VENDOR", name: " CV B ", npwp: "01.234.567.8-901.000" })).toMatchObject({ status: 201, body: { id: CONTACT } });
    expect(calls[0].body).toMatchObject({ kind: "VENDOR", name: "CV B", npwp: "012345678901000", tenant_id: TENANT });
    expect((await send("POST", "/contacts", { kind: "NOPE", name: "x" })).status).toBe(400);
    expect((await send("POST", "/contacts", { kind: "BOTH", name: "" })).status).toBe(400);
    expect(await send("POST", "/contacts", { kind: "BOTH", name: "x", email: "bad" })).toMatchObject({ status: 400, body: { error: "invalid_email" } });
  });

  it("normalises NPWP and NIK to digits and refuses a wrong length; empty becomes null", async () => {
    const { send, calls } = setup({ db: { "POST contacts": [{ id: CONTACT }], "PATCH contacts": [{ id: CONTACT }] } });
    const npwp15 = "01.234.567.8-901.000".replace(/\D/g, "").slice(0, 15);
    expect((await send("POST", "/contacts", { kind: "CUSTOMER", name: "x", npwp: "01.234.567.8-901.000", nik: "3171 0101-0101 0001" })).status).toBe(201);
    expect(calls[0].body).toMatchObject({ npwp: "012345678901000", nik: "3171010101010001" });
    expect((await send("POST", "/contacts", { kind: "CUSTOMER", name: "x", npwp: npwp15 })).status).toBe(201);
    expect((await send("POST", "/contacts", { kind: "CUSTOMER", name: "x", npwp: "", nik: " " })).status).toBe(201);
    expect(calls[2].body).toMatchObject({ npwp: null, nik: null });
    expect((await send("POST", "/contacts", { kind: "CUSTOMER", name: "x", npwp: "12345" })).body.error).toBe("invalid_npwp");
    expect((await send("POST", "/contacts", { kind: "CUSTOMER", name: "x", nik: "123456789012345" })).body.error).toBe("invalid_nik");
    expect((await send("PATCH", `/contacts/${CONTACT}`, { npwp: "abc" })).body.error).toBe("invalid_npwp");
    expect((await send("PATCH", `/contacts/${CONTACT}`, { nik: "3171010101010001" })).status).toBe(200);
  });

  it("a customer lookup includes BOTH contacts and searches by name, scoped to the tenant", async () => {
    const { send, calls } = setup({ db: { "GET contacts": [customer] } });
    expect(await send("GET", "/contacts?kind=CUSTOMER&q=pt&active=true")).toMatchObject({ status: 200, body: { items: [customer], total: 1 } });
    const p = calls[0].url.searchParams;
    expect(p.get("kind")).toBe("in.(CUSTOMER,BOTH)");
    expect(p.get("name")).toBe("ilike.*pt*");
    expect(p.get("is_active")).toBe("eq.true");
    expect(p.get("tenant_id")).toBe(`eq.${TENANT}`);
  });

  it("deactivates through PATCH", async () => {
    const { send, calls } = setup({ db: { "PATCH contacts": [{ id: CONTACT, is_active: false }] } });
    expect(await send("PATCH", `/contacts/${CONTACT}`, { is_active: false })).toMatchObject({ status: 200, body: { is_active: false } });
    expect(calls[0].body).toEqual({ is_active: false });
  });

  it("DELETE of a referenced contact answers 409 contact_in_use; of a missing one 404", async () => {
    const used = setup({ db: { "DELETE contacts": Response.json({ code: "23503", message: "fk" }, { status: 409 }) } });
    expect(await used.send("DELETE", `/contacts/${CONTACT}`)).toMatchObject({ status: 409, body: { error: "contact_in_use" } });
    expect(await setup().send("DELETE", `/contacts/${CONTACT}`)).toMatchObject({ status: 404 });
    expect(await setup({ db: { "DELETE contacts": [{ id: CONTACT }] } }).send("DELETE", `/contacts/${CONTACT}`)).toEqual({ status: 200, body: { ok: true } });
  });
});

describe("documents: drafts", () => {
  it("creates an invoice draft with computed totals and its lines", async () => {
    const { send, calls } = setup({
      db: base({ "POST rpc/save_document": DOC, "GET invoices": [{ id: DOC, status: "DRAFT" }] }),
    });
    const r = await send("POST", "/invoices", draftBody({ wht_preset: "PPH23_JASA" }));
    expect(r.status).toBe(201);
    // one SQL call writes header and lines; no separate table writes
    expect(calls.filter((c) => c.method !== "GET").map((c) => c.url.pathname)).toEqual(["/rest/v1/rpc/save_document"]);
    const save = calls.find((c) => c.url.pathname.endsWith("rpc/save_document"))!.body;
    expect(save).toMatchObject({ p_kind: "INVOICE", p_tenant: TENANT, p_id: null, p_user: USER });
    expect(save.p_header).toMatchObject({
      contact_id: CONTACT, ppn_mode: "DPP_NILAI_LAIN", wht_type: "PPH23", wht_rate: 0.02, wht_preset: "PPH23_JASA",
      subtotal: 1000000, dpp: 916666, ppn: 109999, total: 1109999, wht_amount: 20000,
    });
    expect(save.p_lines).toEqual([{ description: "Jasa", qty: 1, unit_price: 1000000, amount: 1000000, account_id: SALES }]);
  });

  it("wht_preset must be a known preset; it is dropped when there is no withholding", async () => {
    const { send, calls } = setup({ db: base({ "POST rpc/save_document": DOC, "GET invoices": [{ id: DOC }] }) });
    expect((await send("POST", "/invoices", draftBody({ wht_preset: "NOPE" }))).status).toBe(400);
    expect((await send("POST", "/invoices", draftBody({ wht_type: "NONE", wht_preset: "PPH23_JASA" }))).status).toBe(201);
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/save_document"))!.body.p_header.wht_preset).toBeNull();
  });

  it("bills accept vendor_ref and need a vendor or BOTH contact", async () => {
    const vendor = { id: CONTACT, kind: "VENDOR", name: "V" };
    const ok = setup({ db: base({ "GET contacts": [vendor], "POST rpc/save_document": DOC, "GET bills": [{ id: DOC }] }) });
    expect((await ok.send("POST", "/bills", draftBody({ vendor_ref: " F-1 ", ppn_mode: "NONE", wht_type: "NONE" }))).status).toBe(201);
    const save = ok.calls.find((c) => c.url.pathname.endsWith("rpc/save_document"))!.body;
    expect(save.p_kind).toBe("BILL");
    expect(save.p_header).toMatchObject({ vendor_ref: "F-1", total: 1000000, wht_amount: 0, wht_rate: 0 });
  });

  it("refuses a contact of the wrong kind, a missing contact, and bad accounts or lines", async () => {
    expect(await setup({ db: base({ "GET contacts": [{ id: CONTACT, kind: "VENDOR", name: "V" }] }) }).send("POST", "/invoices", draftBody()))
      .toMatchObject({ status: 400, body: { error: "contact_kind_mismatch" } });
    expect(await setup({ db: base({ "GET contacts": [customer] }) }).send("POST", "/bills", draftBody()))
      .toMatchObject({ status: 400, body: { error: "contact_kind_mismatch" } });
    expect(await setup({ db: base({ "GET contacts": [] }) }).send("POST", "/invoices", draftBody()))
      .toMatchObject({ status: 400, body: { error: "contact_not_found" } });
    expect(await setup({ db: base({ "GET accounts": [] }) }).send("POST", "/invoices", draftBody()))
      .toMatchObject({ status: 400, body: { error: "account_not_found" } });
    expect(await setup({ db: base({ "GET accounts": [{ id: SALES, is_active: false }] }) }).send("POST", "/invoices", draftBody()))
      .toMatchObject({ status: 400, body: { error: "account_inactive" } });
    const { send } = setup({ db: base() });
    expect((await send("POST", "/invoices", draftBody({ lines: [] }))).body.error).toBe("invalid_lines");
    expect((await send("POST", "/invoices", draftBody({ lines: [{ description: "x", qty: 0, unit_price: 1, account_id: SALES }] }))).body.error).toBe("invalid_qty");
    expect((await send("POST", "/invoices", draftBody({ wht_rate: 0 }))).body.error).toBe("invalid_rate");
    expect((await send("POST", "/invoices", draftBody({ ppn_mode: "X" }))).status).toBe(400);
    expect((await send("POST", "/invoices", draftBody({ due_date: "2026-03-01" }))).body.error).toBe("invalid_due_date");
    expect((await send("POST", "/invoices", draftBody({ date: "2026-02-30" }))).body.error).toBe("invalid_date");
  });

  it("PATCH refuses a document that is not a DRAFT", async () => {
    const { send, calls } = setup({ db: base({ "GET invoices": [{ ...draftRow, status: "POSTED" }] }) });
    expect(await send("PATCH", `/invoices/${DOC}`, { memo: "x" })).toMatchObject({ status: 409, body: { error: "not_draft" } });
    expect(calls.some((c) => c.method !== "GET")).toBe(false);
  });

  it("PATCH recomputes totals and replaces header and lines in one SQL call", async () => {
    const { send, calls } = setup({
      db: base({ "GET invoices": [draftRow], "POST rpc/save_document": DOC, "GET invoice_lines": [] }),
    });
    const body = { ppn_mode: "FULL", lines: [{ description: "B", qty: 2, unit_price: 500000, account_id: SALES }] };
    expect((await send("PATCH", `/invoices/${DOC}`, body)).status).toBe(200);
    expect(calls.filter((c) => c.method !== "GET").map((c) => c.url.pathname)).toEqual(["/rest/v1/rpc/save_document"]);
    const save = calls.find((c) => c.url.pathname.endsWith("rpc/save_document"))!.body;
    expect(save).toMatchObject({ p_kind: "INVOICE", p_id: DOC, p_tenant: TENANT });
    expect(save.p_header).toMatchObject({ ppn_mode: "FULL", subtotal: 1000000, dpp: 1000000, ppn: 120000, total: 1120000 });
    expect(save.p_lines[0]).toMatchObject({ qty: 2, amount: 1000000 });
  });

  it("a concurrent post surfaces as the SQL refusal not_draft (409)", async () => {
    const refuse = Response.json({ code: "P0001", message: "not_draft" }, { status: 400 });
    const line = { description: "x", qty: 1, unit_price: 100, account_id: SALES };
    const { send } = setup({ db: base({ "GET invoices": [draftRow], "GET invoice_lines": [line], "POST rpc/save_document": refuse }) });
    expect(await send("PATCH", `/invoices/${DOC}`, { memo: "x" })).toMatchObject({ status: 409, body: { error: "not_draft" } });
  });

  it("DELETE only removes DRAFTs", async () => {
    expect(await setup({ db: { "DELETE invoices": [{ id: DOC }] } }).send("DELETE", `/invoices/${DOC}`)).toEqual({ status: 200, body: { ok: true } });
    expect(await setup({ db: { "GET invoices": [{ id: DOC }] } }).send("DELETE", `/invoices/${DOC}`)).toMatchObject({ status: 409, body: { error: "not_draft" } });
    expect(await setup().send("DELETE", `/invoices/${DOC}`)).toMatchObject({ status: 404 });
  });
});

describe("documents: lists and detail", () => {
  it("filters the list per contract with pagination", async () => {
    const { send, calls } = setup({ db: { "GET invoices": [{ id: DOC }] } });
    expect(await send("GET", `/invoices?status=PAID&contact_id=${CONTACT}&from=2026-01-01&to=2026-03-31&page=2&page_size=10`))
      .toMatchObject({ status: 200, body: { items: [{ id: DOC }], total: 1 } });
    const p = calls[0].url.searchParams;
    expect(p.get("status")).toBe("eq.PAID");
    expect(p.get("contact_id")).toBe(`eq.${CONTACT}`);
    expect(p.getAll("date")).toEqual(["gte.2026-01-01", "lte.2026-03-31"]);
    expect([p.get("limit"), p.get("offset")]).toEqual(["10", "10"]);
    expect((await send("GET", "/invoices?status=BOGUS")).status).toBe(400);
  });

  it("GET /:id returns lines and payments; unknown id is 404", async () => {
    const { send } = setup({
      db: { "GET bills": [{ id: DOC, status: "PAID" }], "GET bill_lines": [{ id: "l" }], "GET payments": [{ id: PAY }] },
    });
    expect(await send("GET", `/bills/${DOC}`)).toMatchObject({ status: 200, body: { id: DOC, lines: [{ id: "l" }], payments: [{ id: PAY }] } });
    expect(await setup().send("GET", `/bills/${DOC}`)).toMatchObject({ status: 404 });
  });
});

describe("documents: post, void and payments", () => {
  it("post calls the SQL function with document, user and tenant", async () => {
    const { send, calls } = setup({ db: { "GET invoices": [{ id: DOC, status: "POSTED" }], "POST rpc/post_invoice": null } });
    expect((await send("POST", `/invoices/${DOC}/post`)).status).toBe(200);
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/post_invoice"))!.body).toEqual({ p_id: DOC, p_user: USER, p_tenant: TENANT });
  });

  it("passes SQL refusals through with their codes", async () => {
    const refuse = (message: string) => Response.json({ code: "P0001", message }, { status: 400 });
    const post = setup({ db: { "POST rpc/post_bill": refuse("account_mapping_missing") } });
    expect(await post.send("POST", `/bills/${DOC}/post`)).toMatchObject({ status: 409, body: { error: "account_mapping_missing" } });
    const kind = setup({ db: { "POST rpc/post_invoice": refuse("contact_kind_mismatch") } });
    expect(await kind.send("POST", `/invoices/${DOC}/post`)).toMatchObject({ status: 400, body: { error: "contact_kind_mismatch" } });
    const over = setup({ db: { "POST rpc/pay_invoice": refuse("payment_exceeds_outstanding") } });
    expect(await over.send("POST", `/invoices/${DOC}/payments`, { date: "2026-03-20", amount: 5, cash_account_id: CASH }))
      .toMatchObject({ status: 409, body: { error: "payment_exceeds_outstanding" } });
  });

  it("void defaults to today and passes the date", async () => {
    const { send, calls } = setup({ db: { "GET invoices": [{ id: DOC, status: "VOID" }] } });
    await send("POST", `/invoices/${DOC}/void`, { date: "2026-03-25" });
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/void_invoice"))!.body).toEqual({ p_id: DOC, p_date: "2026-03-25", p_user: USER, p_tenant: TENANT });
    expect((await send("POST", `/invoices/${DOC}/void`, { date: "nope" })).body.error).toBe("invalid_date");
  });

  it("voids a payment through void_payment and returns the document; the payment must belong to it", async () => {
    const { send, calls } = setup({ db: { "GET payments": (c: any) => [{ id: PAY }], "GET bills": [{ id: DOC, status: "POSTED" }], "POST rpc/void_payment": null } });
    const r = await send("POST", `/bills/${DOC}/payments/${PAY}/void`, { date: "2026-03-25" });
    expect(r).toMatchObject({ status: 200, body: { id: DOC, payments: [{ id: PAY }] } });
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/void_payment"))!.body).toEqual({ p_payment_id: PAY, p_date: "2026-03-25", p_user: USER, p_tenant: TENANT });
    const lookup = calls[0].url.searchParams;
    expect([lookup.get("document_type"), lookup.get("document_id")]).toEqual(["eq.BILL", `eq.${DOC}`]);
    expect(await setup().send("POST", `/bills/${DOC}/payments/${PAY}/void`)).toMatchObject({ status: 404 });
    const voided = setup({ db: { "GET payments": [{ id: PAY }], "POST rpc/void_payment": Response.json({ code: "P0001", message: "payment_voided" }, { status: 400 }) } });
    expect(await voided.send("POST", `/bills/${DOC}/payments/${PAY}/void`)).toMatchObject({ status: 409, body: { error: "payment_voided" } });
    const wht = setup({ db: { "POST rpc/pay_bill": Response.json({ code: "P0001", message: "wht_exceeds_document" }, { status: 400 }) } });
    expect(await wht.send("POST", `/bills/${DOC}/payments`, { date: "2026-03-20", amount: 1, wht_amount: 9, cash_account_id: CASH })).toMatchObject({ status: 409, body: { error: "wht_exceeds_document" } });
    const cash = setup({ db: { "POST rpc/pay_bill": Response.json({ code: "P0001", message: "invalid_cash_account" }, { status: 400 }) } });
    expect(await cash.send("POST", `/bills/${DOC}/payments`, { date: "2026-03-20", amount: 1, cash_account_id: CASH })).toMatchObject({ status: 400, body: { error: "invalid_cash_account" } });
  });

  it("records a payment through pay_invoice / pay_bill with the right arguments", async () => {
    const { send, calls } = setup({ db: { "POST rpc/pay_invoice": PAY, "POST rpc/pay_bill": PAY, "GET payments": [{ id: PAY, amount: 900 }] } });
    const body = { date: "2026-03-20", amount: 900, wht_amount: 100, cash_account_id: CASH };
    expect(await send("POST", `/invoices/${DOC}/payments`, body)).toMatchObject({ status: 201, body: { id: PAY } });
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/pay_invoice"))!.body).toEqual({
      p_id: DOC, p_date: "2026-03-20", p_amount: 900, p_wht_amount: 100, p_cash_account_id: CASH, p_user: USER, p_tenant: TENANT,
    });
    expect((await send("POST", `/bills/${DOC}/payments`, { ...body, wht_amount: undefined })).status).toBe(201);
    expect(calls.find((c) => c.url.pathname.endsWith("rpc/pay_bill"))!.body).toMatchObject({ p_amount: 900, p_wht_amount: 0 });
  });

  it("validates payments before calling SQL", async () => {
    const { send, calls } = setup();
    const ok = { date: "2026-03-20", amount: 10, cash_account_id: CASH };
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, amount: 0 })).body.error).toBe("invalid_amount");
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, amount: -1 })).body.error).toBe("invalid_amount");
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, amount: 1.005 })).body.error).toBe("invalid_amount");
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, wht_amount: "5" })).body.error).toBe("invalid_amount");
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, date: "x" })).body.error).toBe("invalid_date");
    expect((await send("POST", `/invoices/${DOC}/payments`, { ...ok, cash_account_id: "nope" })).status).toBe(400);
    expect((await send("POST", `/invoices/not-a-uuid/payments`, ok)).status).toBe(400);
    expect(calls).toEqual([]);
  });
});
