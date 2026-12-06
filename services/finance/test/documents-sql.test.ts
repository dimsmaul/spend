import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { computeDocument } from "../supabase/functions/finance/money";

const db = new PGlite();
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const USER = "11111111-1111-1111-1111-111111111111";

const q = async (sql: string, params: unknown[] = []) => (await db.query<any>(sql, params)).rows;
const refused = async (sql: string, params: unknown[] = []) => {
  try {
    await db.query(sql, params);
  } catch (error: any) {
    return error.message as string;
  }
  return null;
};
const code = async (tenant: string, c: string) => (await q("select id from accounts where tenant_id = $1 and code = $2", [tenant, c]))[0].id as string;

let cash: string, ar: string, ap: string, revenue: string, expense: string, ppnOut: string, ppnIn: string;
let pph23Prepaid: string, pph23Payable: string, pph42Payable: string, otherCash: string;
let customer: string, vendor: string, otherContact: string;

const contact = async (tenant: string, kind: string) =>
  (await q("insert into contacts (tenant_id, kind, name) values ($1, $2, 'X') returning id", [tenant, kind]))[0].id as string;

/** A DRAFT with totals from money.ts, like documents.ts stores them. */
async function draftDoc(table: "invoices" | "bills", opts: {
  contact?: string; date?: string; ppn_mode?: any; wht_type?: any; wht_rate?: number; lines: [number, number, string][];
}) {
  const c = computeDocument(opts.lines.map(([qty, unit_price]) => ({ qty, unit_price })), opts.ppn_mode ?? "NONE", opts.wht_type ?? "NONE", opts.wht_rate ?? 0);
  const [{ id }] = await q(
    `insert into ${table} (tenant_id, contact_id, date, due_date, ppn_mode, subtotal, dpp, ppn, total, wht_type, wht_rate, wht_amount)
     values ($1, $2, $3, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id`,
    [A, opts.contact ?? (table === "invoices" ? customer : vendor), opts.date ?? "2026-03-10", opts.ppn_mode ?? "NONE",
     c.subtotal, c.dpp, c.ppn, c.total, opts.wht_type ?? "NONE", opts.wht_rate ?? 0, c.wht_amount],
  );
  const lineTable = table === "invoices" ? "invoice_lines" : "bill_lines";
  const fk = table === "invoices" ? "invoice_id" : "bill_id";
  for (const [i, l] of c.lines.entries()) {
    await q(`insert into ${lineTable} (${fk}, tenant_id, line_no, description, qty, unit_price, amount, account_id) values ($1, $2, $3, 'l', $4, $5, $6, $7)`,
      [id, A, i + 1, l.qty, l.unit_price, l.amount, opts.lines[i][2]]);
  }
  return { id: id as string, ...c };
}

/** account code -> [debit, credit] of the journal entry */
async function journal(entryId: string) {
  const rows = await q(
    "select a.code, sum(l.debit)::float d, sum(l.credit)::float c from journal_lines l join accounts a on a.id = l.account_id where l.entry_id = $1 group by a.code order by a.code",
    [entryId],
  );
  return Object.fromEntries(rows.map((r: any) => [r.code, [r.d, r.c]]));
}
const row = async (table: string, id: string) => (await q(`select * from ${table} where id = $1`, [id]))[0];
const num = (v: any) => Number(v);
const postInvoice = (id: string) => q("select post_invoice($1, $2, $3)", [id, USER, A]);
const postBill = (id: string) => q("select post_bill($1, $2, $3)", [id, USER, A]);
const payInvoice = (id: string, amount: number, wht: number, acc = cash, tenant: string | null = A, date = "2026-03-20") =>
  q("select pay_invoice($1, $2, $3, $4, $5, $6, $7) as id", [id, date, amount, wht, acc, USER, tenant]);
const payBill = (id: string, amount: number, wht: number, acc = cash) =>
  q("select pay_bill($1, '2026-03-20', $2, $3, $4, $5, $6) as id", [id, amount, wht, acc, USER, A]);

beforeAll(async () => {
  await db.exec(readFileSync(new URL("../supabase/migrations/0001_ledger.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/0002_documents.sql", import.meta.url), "utf8"));
  await q("select seed_chart_of_accounts($1)", [A]);
  await q("select seed_chart_of_accounts($1)", [B]);
  await q("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'FY 2026', '2026-01-01', '2026-12-31')", [A]);
  [cash, ar, ap, revenue, expense, ppnOut, ppnIn, pph23Prepaid, pph23Payable, pph42Payable] = await Promise.all(
    ["1-1100", "1-1300", "2-1100", "4-1000", "6-1000", "2-1200", "1-1400", "1-1500", "2-1300", "2-1310"].map((c) => code(A, c)),
  );
  otherCash = await code(B, "1-1100");
  customer = await contact(A, "CUSTOMER");
  vendor = await contact(A, "VENDOR");
  otherContact = await contact(B, "BOTH");
});

describe("post_invoice", () => {
  it("DPP nilai lain: Dr AR total / Cr revenue / Cr PPN keluaran, numbered INV-2026-0001", async () => {
    const d = await draftDoc("invoices", { ppn_mode: "DPP_NILAI_LAIN", lines: [[1, 1000000, revenue]] });
    expect([d.dpp, d.ppn, d.total]).toEqual([916666, 109999, 1109999]);
    await postInvoice(d.id);
    const inv = await row("invoices", d.id);
    expect(inv.status).toBe("POSTED");
    expect(inv.number).toBe("INV-2026-0001");
    expect(await journal(inv.journal_entry_id)).toEqual({ "1-1300": [1109999, 0], "2-1200": [0, 109999], "4-1000": [0, 1000000] });
    const [e] = await q("select source_type, source_id from journal_entries where id = $1", [inv.journal_entry_id]);
    expect(e).toEqual({ source_type: "INVOICE", source_id: d.id });
  });

  it("FULL mode charges 12% of the whole subtotal; numbers follow the document year", async () => {
    const d = await draftDoc("invoices", { ppn_mode: "FULL", lines: [[2, 500000, revenue]] });
    await postInvoice(d.id);
    const inv = await row("invoices", d.id);
    expect(inv.number).toBe("INV-2026-0002");
    expect(await journal(inv.journal_entry_id)).toEqual({ "1-1300": [1120000, 0], "2-1200": [0, 120000], "4-1000": [0, 1000000] });
  });

  it("without PPN there is no PPN line", async () => {
    const d = await draftDoc("invoices", { lines: [[1, 300000, revenue], [1, 200000, expense]] });
    await postInvoice(d.id);
    expect(await journal((await row("invoices", d.id)).journal_entry_id)).toEqual({ "1-1300": [500000, 0], "4-1000": [0, 300000], "6-1000": [0, 200000] });
  });

  it("refuses non-drafts, wrong contact kind, other tenant, empty and inconsistent documents", async () => {
    const d = await draftDoc("invoices", { lines: [[1, 100, revenue]] });
    await postInvoice(d.id);
    expect(await refused("select post_invoice($1, $2, $3)", [d.id, USER, A])).toBe("not_draft");
    expect(await refused("select post_invoice($1, $2, $3)", [d.id, USER, B])).toBe("not_found");

    const vendorOnly = await draftDoc("invoices", { contact: vendor, lines: [[1, 100, revenue]] });
    expect(await refused("select post_invoice($1, $2)", [vendorOnly.id, USER])).toBe("contact_kind_mismatch");
    const foreign = await draftDoc("invoices", { contact: otherContact, lines: [[1, 100, revenue]] });
    expect(await refused("select post_invoice($1, $2)", [foreign.id, USER])).toBe("contact_not_found");

    const empty = await draftDoc("invoices", { lines: [[1, 100, revenue]] });
    await q("delete from invoice_lines where invoice_id = $1", [empty.id]);
    expect(await refused("select post_invoice($1, $2)", [empty.id, USER])).toBe("document_empty");

    const skewed = await draftDoc("invoices", { lines: [[1, 100, revenue]] });
    await q("update invoice_lines set amount = 99 where invoice_id = $1", [skewed.id]);
    expect(await refused("select post_invoice($1, $2)", [skewed.id, USER])).toBe("document_inconsistent");
  });

  it("refuses a line account of another tenant or an inactive one, and a closed period", async () => {
    const foreignAcc = await draftDoc("invoices", { lines: [[1, 100, await code(B, "4-1000")]] });
    expect(await refused("select post_invoice($1, $2)", [foreignAcc.id, USER])).toBe("account_not_found");
    const inactive = await code(A, "4-2000");
    await q("update accounts set is_active = false where id = $1", [inactive]);
    const d = await draftDoc("invoices", { lines: [[1, 100, inactive]] });
    expect(await refused("select post_invoice($1, $2)", [d.id, USER])).toBe("account_inactive");
    await q("update accounts set is_active = true where id = $1", [inactive]);
    const late = await draftDoc("invoices", { date: "2027-01-05", lines: [[1, 100, revenue]] });
    expect(await refused("select post_invoice($1, $2)", [late.id, USER])).toBe("period_closed");
    expect((await row("invoices", late.id)).status).toBe("DRAFT"); // number counter rolled back too
    expect((await q("select last from document_counters where tenant_id = $1 and prefix = 'INV' and year = 2027", [A])).length).toBe(0);
  });

  it("refuses when a needed mapping account is null", async () => {
    await q("update finance_settings set ppn_output_account_id = null where tenant_id = $1", [A]);
    const withPpn = await draftDoc("invoices", { ppn_mode: "FULL", lines: [[1, 100000, revenue]] });
    expect(await refused("select post_invoice($1, $2)", [withPpn.id, USER])).toBe("account_mapping_missing");
    const noPpn = await draftDoc("invoices", { lines: [[1, 100000, revenue]] });
    await postInvoice(noPpn.id); // PPN account is not needed here
    await q("update finance_settings set ppn_output_account_id = $2 where tenant_id = $1", [A, ppnOut]);
    await q("update finance_settings set ar_account_id = null where tenant_id = $1", [A]);
    const d = await draftDoc("invoices", { lines: [[1, 100000, revenue]] });
    expect(await refused("select post_invoice($1, $2)", [d.id, USER])).toBe("account_mapping_missing");
    await q("update finance_settings set ar_account_id = $2 where tenant_id = $1", [A, ar]);
  });
});

describe("pay_invoice", () => {
  it("partial then full with PPh 23 withheld: statuses, journals, prepaid account", async () => {
    const d = await draftDoc("invoices", { ppn_mode: "DPP_NILAI_LAIN", wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    expect(d.wht_amount).toBe(20000);
    await postInvoice(d.id);

    const [{ id: p1 }] = await payInvoice(d.id, 500000, 0);
    let inv = await row("invoices", d.id);
    expect([inv.status, num(inv.paid_amount), num(inv.wht_settled)]).toEqual(["PARTIAL", 500000, 0]);
    const pay1 = await row("payments", p1);
    expect(await journal(pay1.journal_entry_id)).toEqual({ "1-1100": [500000, 0], "1-1300": [0, 500000] });
    expect((await row("journal_entries", pay1.journal_entry_id)).source_type).toBe("INVOICE_PAYMENT");

    // outstanding is now 1109999 - 500000 = 609999; pay it all with 20000 withheld
    const [{ id: p2 }] = await payInvoice(d.id, 589999, 20000);
    inv = await row("invoices", d.id);
    expect([inv.status, num(inv.paid_amount), num(inv.wht_settled)]).toEqual(["PAID", 1089999, 20000]);
    expect(await journal((await row("payments", p2)).journal_entry_id)).toEqual({
      "1-1100": [589999, 0], "1-1500": [20000, 0], "1-1300": [0, 609999],
    });
    expect(await refused("select pay_invoice($1, '2026-03-21', 1, 0, $2, $3, $4)", [d.id, cash, USER, A])).toBe("not_payable");
  });

  it("PPh 4(2) goes to its own prepaid account", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH4_2", wht_rate: 0.1, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    const [{ id }] = await payInvoice(d.id, 900000, 100000);
    expect(await journal((await row("payments", id)).journal_entry_id)).toEqual({
      "1-1100": [900000, 0], "1-1510": [100000, 0], "1-1300": [0, 1000000],
    });
    expect((await row("invoices", d.id)).status).toBe("PAID");
  });

  it("refuses overpayment, zero payment, wht without wht_type, bad cash account and other tenant", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    expect(await payInvoice(d.id, 1000001, 0).catch((e) => e.message)).toBe("payment_exceeds_outstanding");
    expect(await payInvoice(d.id, 900000, 100001).catch((e) => e.message)).toBe("wht_exceeds_document");
    expect(await payInvoice(d.id, 0, 0).catch((e) => e.message)).toBe("invalid_amount");
    expect(await payInvoice(d.id, -5, 10).catch((e) => e.message)).toBe("invalid_amount");
    expect(await payInvoice(d.id, 100, 0, otherCash).catch((e) => e.message)).toBe("account_not_found");
    expect(await payInvoice(d.id, 100, 0, revenue).catch((e) => e.message)).toBe("invalid_cash_account");
    expect(await payInvoice(d.id, 100, 0, cash, B).catch((e) => e.message)).toBe("not_found");
    const plain = await draftDoc("invoices", { lines: [[1, 1000, revenue]] });
    expect(await payInvoice(plain.id, 1, 0).catch((e) => e.message)).toBe("not_payable"); // still DRAFT
    await postInvoice(plain.id);
    expect(await payInvoice(plain.id, 500, 500).catch((e) => e.message)).toBe("wht_not_allowed");
    expect(num((await row("invoices", d.id)).paid_amount)).toBe(0);
    expect((await q("select count(*)::int n from payments where document_id = $1", [d.id]))[0].n).toBe(0);
  });

  it("a withheld-only payment (amount 0) is allowed", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    const [{ id }] = await payInvoice(d.id, 0, 20000);
    expect(await journal((await row("payments", id)).journal_entry_id)).toEqual({ "1-1300": [0, 20000], "1-1500": [20000, 0] });
    expect((await row("invoices", d.id)).status).toBe("PARTIAL");
  });
});

describe("void_invoice", () => {
  it("reverses a POSTED invoice without payments", async () => {
    const d = await draftDoc("invoices", { ppn_mode: "FULL", lines: [[1, 100000, revenue]] });
    await postInvoice(d.id);
    const entry = (await row("invoices", d.id)).journal_entry_id;
    await q("select void_invoice($1, '2026-03-25', $2, $3)", [d.id, USER, A]);
    expect((await row("invoices", d.id)).status).toBe("VOID");
    expect((await row("journal_entries", entry)).status).toBe("VOID");
    const [rev] = await q("select * from journal_entries where reversal_of = $1", [entry]);
    expect(rev.date.toISOString().slice(0, 10)).toBe("2026-03-25");
    expect(await refused("select void_invoice($1, '2026-03-25', $2)", [d.id, USER])).toBe("not_posted");
  });

  it("refuses a draft, an invoice with payments, and another tenant", async () => {
    const draft = await draftDoc("invoices", { lines: [[1, 100, revenue]] });
    expect(await refused("select void_invoice($1, '2026-03-25', $2)", [draft.id, USER])).toBe("not_posted");
    const d = await draftDoc("invoices", { lines: [[1, 1000, revenue]] });
    await postInvoice(d.id);
    expect(await refused("select void_invoice($1, '2026-03-25', $2, $3)", [d.id, USER, B])).toBe("not_found");
    await payInvoice(d.id, 100, 0);
    expect(await refused("select void_invoice($1, '2026-03-25', $2)", [d.id, USER])).toBe("has_payments");
    await payInvoice(d.id, 900, 0);
    expect(await refused("select void_invoice($1, '2026-03-25', $2)", [d.id, USER])).toBe("has_payments");
  });
});

describe("bills (mirror image)", () => {
  it("posts Dr expense / Dr PPN masukan / Cr AP, numbered BILL-2026-0001", async () => {
    const d = await draftDoc("bills", { ppn_mode: "DPP_NILAI_LAIN", lines: [[1, 1000000, expense]] });
    await postBill(d.id);
    const bill = await row("bills", d.id);
    expect(bill.number).toBe("BILL-2026-0001");
    expect(await journal(bill.journal_entry_id)).toEqual({ "1-1400": [109999, 0], "2-1100": [0, 1109999], "6-1000": [1000000, 0] });
  });

  it("pays with PPh 4(2) withheld into Utang PPh 4(2), and PPh 23 into Utang PPh 23", async () => {
    const d = await draftDoc("bills", { wht_type: "PPH4_2", wht_rate: 0.1, lines: [[1, 2000000, expense]] });
    await postBill(d.id);
    const [{ id }] = await payBill(d.id, 1000000, 200000);
    expect((await row("bills", d.id)).status).toBe("PARTIAL");
    expect(await journal((await row("payments", id)).journal_entry_id)).toEqual({
      "1-1100": [0, 1000000], "2-1100": [1200000, 0], "2-1310": [0, 200000],
    });
    await payBill(d.id, 800000, 0);
    expect((await row("bills", d.id)).status).toBe("PAID");
    expect(await payBill(d.id, 1, 0).catch((e) => e.message)).toBe("not_payable");

    const p23 = await draftDoc("bills", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, expense]] });
    await postBill(p23.id);
    const [{ id: id2 }] = await payBill(p23.id, 980000, 20000);
    expect(await journal((await row("payments", id2)).journal_entry_id)).toEqual({
      "1-1100": [0, 980000], "2-1100": [1000000, 0], "2-1300": [0, 20000],
    });
    expect((await row("payments", id2)).document_type).toBe("BILL");
  });

  it("refuses overpay, customer-only contact, mapping missing, void with payments; voids otherwise", async () => {
    const d = await draftDoc("bills", { lines: [[1, 1000, expense]] });
    await postBill(d.id);
    expect(await payBill(d.id, 1001, 0).catch((e) => e.message)).toBe("payment_exceeds_outstanding");
    expect(await payBill(d.id, 100, 0, otherCash).catch((e) => e.message)).toBe("account_not_found");
    expect(await payBill(d.id, 500, 500).catch((e) => e.message)).toBe("wht_not_allowed");
    await payBill(d.id, 100, 0);
    expect(await refused("select void_bill($1, '2026-03-25', $2)", [d.id, USER])).toBe("has_payments");

    const asCustomer = await draftDoc("bills", { contact: customer, lines: [[1, 100, expense]] });
    expect(await refused("select post_bill($1, $2)", [asCustomer.id, USER])).toBe("contact_kind_mismatch");
    expect(await refused("select post_bill($1, $2, $3)", [asCustomer.id, USER, B])).toBe("not_found");

    await q("update finance_settings set ap_account_id = null where tenant_id = $1", [A]);
    const noAp = await draftDoc("bills", { lines: [[1, 100, expense]] });
    expect(await refused("select post_bill($1, $2)", [noAp.id, USER])).toBe("account_mapping_missing");
    await q("update finance_settings set ap_account_id = $2 where tenant_id = $1", [A, ap]);

    const v = await draftDoc("bills", { ppn_mode: "FULL", lines: [[1, 100000, expense]] });
    await postBill(v.id);
    await q("select void_bill($1, '2026-03-26', $2, $3)", [v.id, USER, A]);
    expect((await row("bills", v.id)).status).toBe("VOID");
    expect(await refused("select void_bill($1, '2026-03-26', $2)", [v.id, USER])).toBe("not_posted");
  });
});

const header = (o: Record<string, unknown> = {}) => ({
  contact_id: customer, date: "2026-03-10", due_date: "2026-03-10", ppn_mode: "NONE", subtotal: 1000, dpp: 1000, ppn: 0, total: 1000,
  wht_type: "NONE", wht_rate: 0, wht_amount: 0, wht_preset: null, memo: "m", ...o,
});
const line = (account: string, amount = 1000) => ({ description: "d", qty: 1, unit_price: amount, amount, account_id: account });
const save = (kind: string, id: string | null, h: object, lines: object[], tenant = A) =>
  q("select save_document($1, $2, $3, $4::jsonb, $5::jsonb, $6) as id", [kind, tenant, id, JSON.stringify(h), JSON.stringify(lines), USER]);
const lineCount = async (table: string, fk: string, id: string) => (await q(`select count(*)::int n from ${table} where ${fk} = $1`, [id]))[0].n;

describe("save_document", () => {
  it("creates a draft with its lines, then replaces header and lines in place", async () => {
    const [{ id }] = await save("INVOICE", null, header({ wht_type: "PPH23", wht_rate: 0.02, wht_amount: 20, wht_preset: "PPH23_JASA" }), [line(revenue, 600), line(expense, 400)]);
    let inv = await row("invoices", id);
    expect([inv.status, inv.wht_preset, num(inv.total), inv.created_by]).toEqual(["DRAFT", "PPH23_JASA", 1000, USER]);
    expect(await lineCount("invoice_lines", "invoice_id", id)).toBe(2);

    await save("INVOICE", id, header({ memo: "changed", subtotal: 300, dpp: 300, total: 300 }), [line(revenue, 300)]);
    inv = await row("invoices", id);
    expect([inv.memo, num(inv.total), inv.created_by]).toEqual(["changed", 300, USER]);
    const lines = await q("select line_no, amount::float a from invoice_lines where invoice_id = $1", [id]);
    expect(lines).toEqual([{ line_no: 1, a: 300 }]);
    await postInvoice(id); // the saved draft is consistent, so it posts
  });

  it("bills keep vendor_ref", async () => {
    const [{ id }] = await save("BILL", null, header({ contact_id: vendor, vendor_ref: "F-9" }), [line(expense)]);
    expect((await row("bills", id)).vendor_ref).toBe("F-9");
    await postBill(id);
  });

  it("is refused for a non-draft, another tenant, wrong kind, foreign contact or account; a failed replace changes nothing", async () => {
    const [{ id }] = await save("INVOICE", null, header(), [line(revenue)]);
    expect(await save("INVOICE", id, header(), [line(revenue)], B).catch((e) => e.message)).toBe("not_found");
    expect(await save("INVOICE", crypto.randomUUID(), header(), [line(revenue)]).catch((e) => e.message)).toBe("not_found");
    expect(await save("INVOICE", null, header({ contact_id: vendor }), [line(revenue)]).catch((e) => e.message)).toBe("contact_kind_mismatch");
    expect(await save("INVOICE", null, header({ contact_id: otherContact }), [line(revenue)]).catch((e) => e.message)).toBe("contact_not_found");
    expect(await save("BILL", null, header(), [line(expense)]).catch((e) => e.message)).toBe("contact_kind_mismatch");
    expect(await save("INVOICE", null, header(), [line(await code(B, "4-1000"))]).catch((e) => e.message)).toBe("account_not_found");
    const inactive = await code(A, "4-2000");
    await q("update accounts set is_active = false where id = $1", [inactive]);
    expect(await save("INVOICE", id, header({ memo: "new" }), [line(revenue, 1), line(inactive, 999)]).catch((e) => e.message)).toBe("account_inactive");
    await q("update accounts set is_active = true where id = $1", [inactive]);
    // nothing of the failed replace is visible
    expect((await row("invoices", id)).memo).toBe("m");
    expect((await q("select amount::float a from invoice_lines where invoice_id = $1", [id]))).toEqual([{ a: 1000 }]);

    await postInvoice(id);
    expect(await save("INVOICE", id, header({ memo: "late" }), [line(revenue)]).catch((e) => e.message)).toBe("not_draft");
    expect((await row("invoices", id)).memo).toBe("m");
    expect(await lineCount("invoice_lines", "invoice_id", id)).toBe(1);
  });
});

describe("draft guards", () => {
  it("lines and money/contact/date fields of a posted document cannot change; status, paid and memo can", async () => {
    for (const [table, lineTable, fk, post, contactId, acc] of [
      ["invoices", "invoice_lines", "invoice_id", postInvoice, customer, revenue],
      ["bills", "bill_lines", "bill_id", postBill, vendor, expense],
    ] as const) {
      const d = await draftDoc(table, { lines: [[1, 1000, acc]] });
      expect(await refused(`update ${table} set memo = 'drafts may change', wht_preset = 'X' where id = $1`, [d.id])).toBeNull();
      await post(d.id);
      for (const set of ["total = 5", "subtotal = 5", "ppn = 1", "dpp = 1", "wht_type = 'PPH23'", "wht_rate = 0.5", "wht_amount = 1", "wht_preset = 'Y'",
        "ppn_mode = 'FULL'", "date = '2026-03-11'", "due_date = '2026-04-11'", `contact_id = '${contactId === customer ? vendor : customer}'`]) {
        expect(await refused(`update ${table} set ${set} where id = $1`, [d.id])).toBe("not_draft");
      }
      expect(await refused(`update ${lineTable} set amount = 1 where ${fk} = $1`, [d.id])).toBe("not_draft");
      expect(await refused(`delete from ${lineTable} where ${fk} = $1`, [d.id])).toBe("not_draft");
      expect(await refused(`insert into ${lineTable} (${fk}, tenant_id, line_no, description, qty, unit_price, amount, account_id) values ($1, $2, 9, 'x', 1, 1, 1, $3)`, [d.id, A, acc])).toBe("not_draft");
      expect(await refused(`update ${table} set memo = 'ok' where id = $1`, [d.id])).toBeNull();
      expect(await lineCount(lineTable, fk, d.id)).toBe(1);
    }
  });

  it("a draft can still be deleted with its lines", async () => {
    const d = await draftDoc("invoices", { lines: [[1, 100, revenue]] });
    await q("delete from invoices where id = $1", [d.id]);
    expect(await lineCount("invoice_lines", "invoice_id", d.id)).toBe(0);
  });

  it("the functions are not executable by public", async () => {
    const rows = await q("select proacl::text acl from pg_proc where proname in ('save_document', 'post_invoice', 'pay_bill', 'void_payment')");
    expect(rows).toHaveLength(4);
    for (const { acl } of rows) expect(acl).not.toMatch(/[{,]=X\//); // an empty grantee is PUBLIC
  });
});

describe("payment limits", () => {
  it("withholding cannot exceed the document's wht_amount across payments", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    await payInvoice(d.id, 0, 15000);
    expect(await payInvoice(d.id, 0, 5001).catch((e) => e.message)).toBe("wht_exceeds_document");
    await payInvoice(d.id, 0, 5000);
    expect(await payInvoice(d.id, 0, 1).catch((e) => e.message)).toBe("wht_exceeds_document");
    const b = await draftDoc("bills", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, expense]] });
    await postBill(b.id);
    expect(await payBill(b.id, 0, 20001).catch((e) => e.message)).toBe("wht_exceeds_document");
  });

  it("wht_base follows the share withheld; the final payment takes the remainder so bases add up to the subtotal", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000003, revenue]] });
    expect(d.wht_amount).toBe(20000);
    await postInvoice(d.id);
    const [{ id: none }] = await payInvoice(d.id, 1000, 0);
    const [{ id: p1 }] = await payInvoice(d.id, 0, 7000);
    const [{ id: p2 }] = await payInvoice(d.id, 0, 13000);
    expect(num((await row("payments", none)).wht_base)).toBe(0);
    expect(num((await row("payments", p1)).wht_base)).toBe(350001.05);
    expect(num((await row("payments", p2)).wht_base)).toBe(650001.95);
    const [{ sum }] = await q("select sum(wht_base)::float sum from payments where document_id = $1", [d.id]);
    expect(sum).toBe(1000003);
  });

  it("the cash account cannot be a mapped control account, nor inactive", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    for (const acc of [ar, ppnIn, pph23Prepaid]) {
      expect(await payInvoice(d.id, 100, 0, acc).catch((e) => e.message)).toBe("invalid_cash_account");
    }
    const bill = await draftDoc("bills", { lines: [[1, 1000, expense]] });
    await postBill(bill.id);
    for (const acc of [ap, ppnOut, pph23Payable, pph42Payable]) {
      expect(await payBill(bill.id, 100, 0, acc).catch((e) => e.message)).toBe("invalid_cash_account");
    }
    // a LIABILITY control account is refused as well (not an asset), and so is retained earnings
    const [{ retained_earnings_account_id: re }] = await q("select retained_earnings_account_id from finance_settings where tenant_id = $1", [A]);
    expect(await payBill(bill.id, 100, 0, re).catch((e) => e.message)).toBe("invalid_cash_account");
    await q("update accounts set is_active = false where id = $1", [cash]);
    expect(await payInvoice(d.id, 100, 0).catch((e) => e.message)).toBe("account_inactive");
    await q("update accounts set is_active = true where id = $1", [cash]);
    await payInvoice(d.id, 100, 0);
  });
});

describe("void_payment", () => {
  const voidPayment = (id: string, tenant: string | null = A, date = "2026-03-25") =>
    q("select void_payment($1, $2, $3, $4)", [id, date, USER, tenant]);

  it("reverses the journal, restores amounts and status, and keeps the row as VOID", async () => {
    const d = await draftDoc("invoices", { wht_type: "PPH23", wht_rate: 0.02, lines: [[1, 1000000, revenue]] });
    await postInvoice(d.id);
    const [{ id: p1 }] = await payInvoice(d.id, 500000, 0);
    const [{ id: p2 }] = await payInvoice(d.id, 480000, 20000);
    expect((await row("invoices", d.id)).status).toBe("PAID");

    await voidPayment(p2);
    const inv = await row("invoices", d.id);
    expect([inv.status, num(inv.paid_amount), num(inv.wht_settled)]).toEqual(["PARTIAL", 500000, 0]);
    const pay = await row("payments", p2);
    expect(pay.status).toBe("VOID");
    expect(pay.voided_at).not.toBeNull();
    expect(await journal(pay.reversal_entry_id)).toEqual({ "1-1100": [0, 480000], "1-1500": [0, 20000], "1-1300": [500000, 0] });
    expect((await row("journal_entries", pay.journal_entry_id)).status).toBe("VOID");
    expect(await journal(pay.journal_entry_id)).toEqual({ "1-1100": [480000, 0], "1-1500": [20000, 0], "1-1300": [0, 500000] });

    expect(await voidPayment(p2).catch((e) => e.message)).toBe("payment_voided");
    expect(await voidPayment(p1, B).catch((e) => e.message)).toBe("not_found");
    expect(await q("select void_invoice($1, '2026-03-26', $2, $3)", [d.id, USER, A]).catch((e) => e.message)).toBe("has_payments");

    // the withholding room is back, and the voided payment's base no longer counts
    const [{ id: p3 }] = await payInvoice(d.id, 480000, 20000);
    expect(num((await row("payments", p3)).wht_base)).toBe(1000000);

    await voidPayment(p3);
    await voidPayment(p1);
    const back = await row("invoices", d.id);
    expect([back.status, num(back.paid_amount), num(back.wht_settled)]).toEqual(["POSTED", 0, 0]);
    // all payments voided: the document itself can now be voided
    await q("select void_invoice($1, '2026-03-26', $2, $3)", [d.id, USER, A]);
    expect((await row("invoices", d.id)).status).toBe("VOID");
  });

  it("works for bills too, and a half-paid document returns to PARTIAL", async () => {
    const b = await draftDoc("bills", { wht_type: "PPH4_2", wht_rate: 0.1, lines: [[1, 2000000, expense]] });
    await postBill(b.id);
    const [{ id: p1 }] = await payBill(b.id, 1000000, 200000);
    await payBill(b.id, 300000, 0);
    await voidPayment(p1);
    const bill = await row("bills", b.id);
    expect([bill.status, num(bill.paid_amount), num(bill.wht_settled)]).toEqual(["PARTIAL", 300000, 0]);
    expect((await row("payments", p1)).status).toBe("VOID");
  });

  it("refuses a missing payment", async () => {
    expect(await voidPayment(crypto.randomUUID()).catch((e) => e.message)).toBe("not_found");
  });
});

describe("ledger integrity", () => {
  it("every posted entry balances and the trial balance sums to zero", async () => {
    const [{ unbalanced }] = await q(
      "select count(*)::int unbalanced from (select entry_id from journal_lines group by entry_id having sum(debit) <> sum(credit)) x",
    );
    expect(unbalanced).toBe(0);
    const rows = await q("select closing from report_trial_balance($1, null, null)", [A]);
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.reduce((s: number, r: any) => s + num(r.closing), 0)).toBe(0);
    const [{ n }] = await q("select count(*)::int n from journal_entries where tenant_id = $1 and status = 'DRAFT'", [A]);
    expect(n).toBe(0);
  });
});
