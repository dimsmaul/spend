// Contacts, invoices, bills and payments (CONTRACT.md "Documents").
// Invoices and bills are the same shape, so one config drives both route sets.
import { DbError, type Db } from "./db.ts";
import { computeDocument, WHT_PRESETS, type PpnMode, type WhtType } from "./money.ts";
import {
  bad, date, HttpError, isUuid, money, oneOf, optText, pageParams, reply, text, today, uuid,
  type Ctx, type Route,
} from "./route.ts";

const found = <T>(row: T | null | undefined): T => {
  if (!row) throw new HttpError(404, "not_found");
  return row;
};

// ---------------------------------------------------------------- contacts

const KINDS = ["CUSTOMER", "VENDOR", "BOTH"] as const;

/** NPWP/NIK as digits only (dots, dashes and spaces stripped); empty is null, a wrong length is `code`. */
function taxId(v: unknown, shape: RegExp, code: string) {
  const raw = optText(v, 30);
  if (raw === null) return null;
  const digits = raw.replace(/[.\-\s]/g, "");
  if (!digits) return null;
  if (!shape.test(digits)) throw bad(code);
  return digits;
}

/** Only the fields present in `body` are returned when `partial`. */
function contactFields(body: any, partial: boolean) {
  const has = (k: string) => !partial || body[k] !== undefined;
  const out: Record<string, unknown> = {};
  if (has("kind")) out.kind = oneOf(body.kind, KINDS);
  if (has("name")) out.name = text(body.name);
  if (has("npwp")) out.npwp = taxId(body.npwp, /^(\d{15}|\d{16})$/, "invalid_npwp");
  if (has("nik")) out.nik = taxId(body.nik, /^\d{16}$/, "invalid_nik");
  if (has("address")) out.address = optText(body.address, 500);
  if (has("email")) {
    const email = optText(body.email, 200);
    if (email && !/^[^@\s]+@[^@\s]+$/.test(email)) throw bad("invalid_email");
    out.email = email;
  }
  if (partial && body.is_active !== undefined) {
    if (typeof body.is_active !== "boolean") throw bad();
    out.is_active = body.is_active;
  }
  return out;
}

const contactRoutes: Route[] = [
  {
    method: "GET",
    pattern: "/contacts",
    permission: "finance.contacts.read",
    async run({ db, query }) {
      const filter: any[] = [];
      if (query.kind) {
        const kind = oneOf(query.kind, KINDS);
        // a customer lookup also finds BOTH contacts
        filter.push(kind === "BOTH" ? ["kind", "eq", "BOTH"] : ["kind", "in", [kind, "BOTH"]]);
      }
      if (query.q?.trim()) filter.push(["name", "ilike", `*${query.q.trim()}*`]);
      const where = query.active === undefined ? undefined : { is_active: query.active === "true" };
      return db.page("contacts", { where, filter, order: "name.asc", ...pageParams(query) });
    },
  },
  {
    method: "POST",
    pattern: "/contacts",
    permission: "finance.contacts.manage",
    async run({ db, body }) {
      return reply(201, (await db.insert("contacts", contactFields(body, false)))[0]);
    },
  },
  {
    method: "GET",
    pattern: "/contacts/:id",
    permission: "finance.contacts.read",
    async run({ db, params }) {
      return found(await db.one("contacts", { where: { id: uuid(params.id) } }));
    },
  },
  {
    method: "PATCH",
    pattern: "/contacts/:id",
    permission: "finance.contacts.manage",
    async run({ db, params, body }) {
      const patch = contactFields(body, true);
      const id = uuid(params.id);
      if (!Object.keys(patch).length) return found(await db.one("contacts", { where: { id } }));
      return found((await db.update("contacts", { where: { id } }, patch))[0]);
    },
  },
  {
    method: "DELETE",
    pattern: "/contacts/:id",
    permission: "finance.contacts.manage",
    async run({ db, params }) {
      try {
        found((await db.remove("contacts", { where: { id: uuid(params.id) } }))[0]);
      } catch (error) {
        // referenced by an invoice or bill: deactivate it instead (PATCH is_active=false)
        if (error instanceof DbError && error.pg === "23503") throw new HttpError(409, "contact_in_use");
        throw error;
      }
      return { ok: true };
    },
  },
];

// ---------------------------------------------------------------- invoices and bills

interface Kind {
  path: string;
  table: string;
  lineTable: string;
  fk: string;
  type: "INVOICE" | "BILL";
  contactKinds: string[];
  read: string;
  manage: string;
  rpc: { post: string; pay: string; void: string };
}

const KINDS_CFG: Kind[] = [
  {
    path: "/invoices", table: "invoices", lineTable: "invoice_lines", fk: "invoice_id", type: "INVOICE",
    contactKinds: ["CUSTOMER", "BOTH"], read: "finance.invoices.read", manage: "finance.invoices.manage",
    rpc: { post: "post_invoice", pay: "pay_invoice", void: "void_invoice" },
  },
  {
    path: "/bills", table: "bills", lineTable: "bill_lines", fk: "bill_id", type: "BILL",
    contactKinds: ["VENDOR", "BOTH"], read: "finance.bills.read", manage: "finance.bills.manage",
    rpc: { post: "post_bill", pay: "pay_bill", void: "void_bill" },
  },
];

const PAYMENTS = "finance.payments.manage";
const PPN_MODES = ["NONE", "DPP_NILAI_LAIN", "FULL"] as const;
const WHT_TYPES = ["NONE", "PPH23", "PPH4_2"] as const;

interface DocInput {
  contact_id: string;
  date: string;
  due_date: string;
  ppn_mode: PpnMode;
  wht_type: WhtType;
  wht_rate: number;
  wht_preset: string | null;
  memo: string | null;
  vendor_ref?: string | null;
  lines: { description: string; qty: number; unit_price: number; account_id: string }[];
}

/** Validates a full document body (shape only) and the contact/account references. */
async function parseDocument(db: Db, k: Kind, body: any): Promise<DocInput> {
  const docDate = date(body.date);
  const due_date = body.due_date === undefined || body.due_date === null ? docDate : date(body.due_date);
  if (due_date < docDate) throw bad("invalid_due_date");
  const wht_type = oneOf(body.wht_type ?? "NONE", WHT_TYPES);
  let wht_rate = 0;
  if (wht_type !== "NONE") {
    wht_rate = Number(body.wht_rate);
    // numeric(7,4): a fraction such as 0.02 or 0.0175
    if (!(wht_rate > 0 && wht_rate <= 1) || Math.abs(wht_rate * 10000 - Math.round(wht_rate * 10000)) > 1e-6) throw bad("invalid_rate");
  }
  // a label only: wht_type and wht_rate stay authoritative
  const wht_preset = body.wht_preset === undefined || body.wht_preset === null || wht_type === "NONE"
    ? null
    : oneOf(body.wht_preset, WHT_PRESETS.map((p) => p.key));
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 200) throw bad("invalid_lines");
  const lines = body.lines.map((l: any) => {
    const qty = l?.qty;
    if (typeof qty !== "number" || !(qty > 0) || qty > 1e9 || Math.abs(qty * 10000 - Math.round(qty * 10000)) > 1e-6) throw bad("invalid_qty");
    return { description: text(l?.description, 500), qty, unit_price: money(l?.unit_price), account_id: uuid(l?.account_id) };
  });

  const contact = await db.one("contacts", { where: { id: uuid(body.contact_id) } });
  if (!contact) throw bad("contact_not_found");
  if (!k.contactKinds.includes(contact.kind)) throw bad("contact_kind_mismatch");

  const ids = [...new Set(lines.map((l: any) => l.account_id))] as string[];
  const accounts = await db.select("accounts", { columns: "id,is_active", filter: [["id", "in", ids]] });
  if (accounts.length !== ids.length) throw bad("account_not_found");
  if (accounts.some((a: any) => !a.is_active)) throw bad("account_inactive");

  return {
    contact_id: contact.id, date: docDate, due_date, ppn_mode: oneOf(body.ppn_mode ?? "NONE", PPN_MODES), wht_type, wht_rate, wht_preset,
    memo: optText(body.memo, 1000),
    ...(k.type === "BILL" ? { vendor_ref: optText(body.vendor_ref, 100) } : {}),
    lines,
  };
}

function totals(input: DocInput) {
  const c = computeDocument(input.lines, input.ppn_mode, input.wht_type, input.wht_rate);
  const { lines, ...sums } = c;
  return { lines, doc: sums };
}

const docFields = (input: DocInput) => {
  const { lines: _lines, ...rest } = input;
  return rest;
};

/** Header and lines go to SQL in one call: a create or a replace of a DRAFT is all or nothing. */
async function save(ctx: Ctx, k: Kind, input: DocInput, id: string | null) {
  const { lines, doc } = totals(input);
  const saved = await ctx.db.rpc<string>("save_document", {
    p_kind: k.type,
    p_tenant: ctx.tenantId,
    p_id: id,
    p_header: { ...docFields(input), ...doc },
    p_lines: lines.map((l) => ({ description: l.description, qty: l.qty, unit_price: l.unit_price, amount: l.amount, account_id: l.account_id })),
    p_user: ctx.user.user_id,
  });
  if (!isUuid(saved)) throw new HttpError(500, "internal_error");
  return saved;
}

/** The document with contact, lines and payments. */
async function load(db: Db, k: Kind, id: string) {
  const doc = found(await db.one(k.table, { where: { id }, columns: "*,contact:contacts(id,kind,name,npwp,nik)" }));
  const [lines, payments] = await Promise.all([
    db.select(k.lineTable, { where: { [k.fk]: id }, order: "line_no.asc" }),
    db.select("payments", { where: { document_type: k.type, document_id: id }, order: "date.asc,created_at.asc" }),
  ]);
  return { ...doc, lines, payments };
}

function documentRoutes(k: Kind): Route[] {
  const id = (ctx: Ctx) => uuid(ctx.params.id);
  const dateOrToday = (v: unknown) => (v === undefined || v === null ? today() : date(v));
  const rpcDoc = (ctx: Ctx) => ({ p_id: id(ctx), p_user: ctx.user.user_id, p_tenant: ctx.tenantId });

  return [
    {
      method: "GET",
      pattern: k.path,
      permission: k.read,
      async run({ db, query }) {
        const filter: any[] = [];
        if (query.from) filter.push(["date", "gte", date(query.from)]);
        if (query.to) filter.push(["date", "lte", date(query.to)]);
        const where: Record<string, string> = {};
        if (query.status) where.status = oneOf(query.status, ["DRAFT", "POSTED", "PARTIAL", "PAID", "VOID"] as const);
        if (query.contact_id) where.contact_id = uuid(query.contact_id);
        return db.page(k.table, {
          where, filter, columns: "*,contact:contacts(id,name)", order: "date.desc,created_at.desc", ...pageParams(query),
        });
      },
    },
    { method: "GET", pattern: `${k.path}/:id`, permission: k.read, run: (ctx) => load(ctx.db, k, id(ctx)) },
    {
      method: "POST",
      pattern: k.path,
      permission: k.manage,
      async run(ctx) {
        const { db, body } = ctx;
        const input = await parseDocument(db, k, body);
        const saved = await save(ctx, k, input, null);
        return reply(201, await load(db, k, saved));
      },
    },
    {
      method: "PATCH",
      pattern: `${k.path}/:id`,
      permission: k.manage,
      async run(ctx) {
        const { db, body } = ctx;
        const docId = id(ctx);
        const current = await load(db, k, docId);
        if (current.status !== "DRAFT") throw new HttpError(409, "not_draft");
        const merged = {
          ...current,
          ...body,
          lines: body.lines ?? current.lines.map((l: any) => ({ description: l.description, qty: l.qty, unit_price: l.unit_price, account_id: l.account_id })),
        };
        const input = await parseDocument(db, k, merged);
        // save_document locks the row and refuses a non-DRAFT, so a concurrent post wins cleanly
        await save(ctx, k, input, docId);
        return load(db, k, docId);
      },
    },
    {
      method: "DELETE",
      pattern: `${k.path}/:id`,
      permission: k.manage,
      async run(ctx) {
        const docId = id(ctx);
        const removed = await ctx.db.remove(k.table, { where: { id: docId, status: "DRAFT" } });
        if (!removed.length) {
          found(await ctx.db.one(k.table, { where: { id: docId } }));
          throw new HttpError(409, "not_draft");
        }
        return { ok: true };
      },
    },
    {
      method: "POST",
      pattern: `${k.path}/:id/post`,
      permission: k.manage,
      async run(ctx) {
        await ctx.db.rpc(k.rpc.post, rpcDoc(ctx));
        return load(ctx.db, k, id(ctx));
      },
    },
    {
      method: "POST",
      pattern: `${k.path}/:id/void`,
      permission: k.manage,
      async run(ctx) {
        await ctx.db.rpc(k.rpc.void, { p_id: id(ctx), p_date: dateOrToday(ctx.body.date), p_user: ctx.user.user_id, p_tenant: ctx.tenantId });
        return load(ctx.db, k, id(ctx));
      },
    },
    {
      method: "POST",
      pattern: `${k.path}/:id/payments`,
      permission: PAYMENTS,
      async run(ctx) {
        const { body } = ctx;
        const amount = money(body.amount ?? 0);
        const wht_amount = money(body.wht_amount ?? 0);
        if (amount + wht_amount <= 0) throw bad("invalid_amount");
        const paymentId = await ctx.db.rpc<string>(k.rpc.pay, {
          p_id: id(ctx),
          p_date: date(body.date),
          p_amount: amount,
          p_wht_amount: wht_amount,
          p_cash_account_id: uuid(body.cash_account_id),
          p_user: ctx.user.user_id,
          p_tenant: ctx.tenantId,
        });
        if (!isUuid(paymentId)) throw new HttpError(500, "internal_error");
        return reply(201, found(await ctx.db.one("payments", { where: { id: paymentId } })));
      },
    },
    {
      method: "POST",
      pattern: `${k.path}/:id/payments/:paymentId/void`,
      permission: PAYMENTS,
      async run(ctx) {
        const docId = id(ctx);
        // the payment must belong to this document (and tenant: the db client is tenant scoped)
        const pay = found(await ctx.db.one("payments", { where: { id: uuid(ctx.params.paymentId), document_type: k.type, document_id: docId } }));
        await ctx.db.rpc("void_payment", { p_payment_id: pay.id, p_date: dateOrToday(ctx.body.date), p_user: ctx.user.user_id, p_tenant: ctx.tenantId });
        return load(ctx.db, k, docId);
      },
    },
  ];
}

export const routes: Route[] = [...contactRoutes, ...KINDS_CFG.flatMap(documentRoutes)];
