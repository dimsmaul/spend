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
    expect(await payInvoice(d.id, 900000, 100001).catch((e) => e.message)).toBe("payment_exceeds_outstanding");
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
