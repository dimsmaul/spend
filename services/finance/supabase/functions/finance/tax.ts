// PPN and withholding recaps and Coretax exports (CONTRACT.md "Tax"). Read-only.
import type { Db } from "./db.ts";
import { WHT_PRESETS } from "./money.ts";
import { bad, csv, oneOf, type Route } from "./route.ts";
import { bupotCsv, efakturCsv } from "./tax-csv.ts";

const PERM = "finance.tax.read";
const STATUSES = ["POSTED", "PARTIAL", "PAID"];
const WHT_TYPES = ["PPH23", "PPH4_2"] as const;
const pad = (n: number) => String(n).padStart(2, "0");
const round2 = (n: number) => Math.round(n * 100) / 100;

/** First day of the month and first day of the next (exclusive end), as YYYY-MM-DD. */
export function monthRange(year: number, month: number) {
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  return { from: `${year}-${pad(month)}-01`, to: next };
}

export function period(query: Record<string, string>) {
  const year = Number(query.year);
  const month = Number(query.month);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw bad("invalid_year");
  if (!Number.isInteger(month) || month < 1 || month > 12) throw bad("invalid_month");
  return { year, month, ...monthRange(year, month) };
}

const PRESET_CODES = new Map<string, string | null>(WHT_PRESETS.map((p) => [p.key, p.tax_object_code]));

const contactOf = (r: any) => (Array.isArray(r.contacts) ? r.contacts[0] : r.contacts) ?? {};
const total = (rows: { ppn: number }[]) => round2(rows.reduce((s, r) => s + r.ppn, 0));

/** Documents of the month with PPN (not NONE), posted or later, oldest first. */
const ppnDocs = (db: Db, table: "invoices" | "bills", from: string, to: string, extra = "") =>
  db.select(table, {
    columns: `id,number,date,ppn_mode,subtotal,dpp,ppn,contacts(name,npwp,nik${extra})`,
    filter: [["date", "gte", from], ["date", "lt", to], ["status", "in", STATUSES], ["ppn_mode", "neq", "NONE"]],
    order: "date.asc,number.asc",
  });

const ppnRow = (idKey: string, r: any) => ({
  [idKey]: r.id, number: r.number, date: r.date, contact_name: contactOf(r).name ?? null,
  npwp: contactOf(r).npwp ?? null, dpp: Number(r.dpp), ppn: Number(r.ppn),
});

/** Payments of the month that carried withholding, joined to their document of the right kind. */
async function withholdingFor(db: Db, p: { from: string; to: string }, type: string, side: string) {
  const invoices = side === "withheld_from_us";
  const payments = await db.select("payments", {
    columns: "id,date,document_id,wht_amount,wht_base",
    where: { document_type: invoices ? "INVOICE" : "BILL", status: "ACTIVE" },
    filter: [["date", "gte", p.from], ["date", "lt", p.to], ["wht_amount", "gt", 0]],
    order: "date.asc,created_at.asc",
  });
  if (!payments.length) return [];
  const docs = await db.select(invoices ? "invoices" : "bills", {
    columns: "id,number,date,wht_rate,wht_preset,contacts(name,npwp,nik)",
    where: { wht_type: type },
    filter: [["id", "in", [...new Set<string>(payments.map((x: any) => x.document_id))]]],
  });
  const byId = new Map(docs.map((d: any) => [d.id, d]));
  return payments.flatMap((x: any) => {
    const d: any = byId.get(x.document_id);
    if (!d) return []; // the document has another wht_type
    const c = contactOf(d);
    return [{
      payment_id: x.id, date: x.date, document_number: d.number, document_date: d.date,
      contact_name: c.name ?? null, npwp: c.npwp ?? null, nik: c.nik ?? null,
      tax_object_code: PRESET_CODES.get(d.wht_preset) ?? null,
      base: Number(x.wht_base), rate: Number(d.wht_rate), amount: Number(x.wht_amount),
    }];
  });
}

export const routes: Route[] = [
  { method: "GET", pattern: "/tax/presets", permission: PERM, run: async () => ({ items: WHT_PRESETS }) },
  {
    method: "GET",
    pattern: "/tax/ppn",
    permission: PERM,
    async run({ db, query }) {
      const { from, to } = period(query);
      const [inv, bills] = await Promise.all([ppnDocs(db, "invoices", from, to), ppnDocs(db, "bills", from, to)]);
      const output = inv.map((r: any) => ppnRow("invoice_id", r));
      const input = bills.map((r: any) => ppnRow("bill_id", r));
      const total_output = total(output);
      const total_input = total(input);
      return { output, input, total_output, total_input, net: round2(total_output - total_input) };
    },
  },
  {
    method: "GET",
    pattern: "/tax/withholding",
    permission: PERM,
    async run({ db, query }) {
      const p = period(query);
      const type = oneOf(query.type, WHT_TYPES);
      const side = oneOf(query.side, ["withheld_from_us", "withheld_by_us"] as const);
      const items = (await withholdingFor(db, p, type, side)).map(({ document_date: _d, tax_object_code: _c, ...r }) => r);
      return { type, side, items, total: round2(items.reduce((s, r) => s + r.amount, 0)) };
    },
  },
  {
    method: "GET",
    pattern: "/tax/export/efaktur.csv",
    permission: PERM,
    async run({ db, query }) {
      const { year, month, from, to } = period(query);
      const docs = await ppnDocs(db, "invoices", from, to, ",address");
      const text = efakturCsv(docs.map((r: any) => ({
        date: r.date, number: r.number, buyer_id: contactOf(r).npwp || contactOf(r).nik || null,
        buyer_name: contactOf(r).name ?? "", buyer_address: contactOf(r).address ?? null,
        subtotal: Number(r.subtotal), dpp: Number(r.dpp), ppn: Number(r.ppn), ppn_mode: r.ppn_mode,
      })));
      return csv(text, `efaktur-${year}-${pad(month)}.csv`);
    },
  },
  {
    method: "GET",
    pattern: "/tax/export/bupot.csv",
    permission: PERM,
    async run({ db, query }) {
      const p = period(query);
      const type = oneOf(query.type, WHT_TYPES);
      const rows = await withholdingFor(db, p, type, "withheld_by_us");
      const text = bupotCsv(rows.map((r) => ({
        year: p.year, month: p.month, recipient_id: r.npwp || r.nik, name: r.contact_name ?? "", tax_object_code: r.tax_object_code,
        base: r.base, rate: r.rate, amount: r.amount, document_number: r.document_number, document_date: r.document_date,
      })));
      return csv(text, `bupot-${type.toLowerCase()}-${p.year}-${pad(p.month)}.csv`);
    },
  },
];
