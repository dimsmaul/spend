// Ledger endpoints: setup, settings, chart of accounts, fiscal years, journals, reports.
import type { Db } from "./db.ts";
import {
  bad, date, HttpError, isDate, money, oneOf, optText, pageParams, reply, text, today, uuid,
  type Ctx, type Route,
} from "./route.ts";

const ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] as const;
const MAPPING_KEYS = [
  "ar_account_id", "ap_account_id", "ppn_output_account_id", "ppn_input_account_id",
  "pph23_prepaid_account_id", "pph23_payable_account_id", "pph42_prepaid_account_id",
  "pph42_payable_account_id", "retained_earnings_account_id",
] as const;

// ---------------------------------------------------------------- helpers

/** Every id must be an account of this tenant. */
async function assertAccounts(db: Db, ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  const rows = await db.select("accounts", { columns: "id", filter: [["id", "in", unique]] });
  if (rows.length !== unique.length) throw bad("account_not_found");
}

interface JournalLine { account_id: string; debit: number; credit: number; memo: string | null }

function journalLines(value: unknown): JournalLine[] {
  if (!Array.isArray(value) || value.length > 500) throw bad();
  if (value.length < 2) throw bad("journal_too_few_lines");
  return value.map((raw: any) => {
    const debit = money(raw?.debit ?? 0);
    const credit = money(raw?.credit ?? 0);
    if (debit > 0 === credit > 0) throw bad("invalid_line"); // exactly one side
    return { account_id: uuid(raw?.account_id), debit, credit, memo: optText(raw?.memo) };
  });
}

async function journalWithLines(db: Db, id: string) {
  const entry = await db.one("journal_entries", { where: { id } });
  if (!entry) throw new HttpError(404, "not_found");
  const lines = await db.select("journal_lines", {
    where: { entry_id: id },
    columns: "*,account:accounts(id,code,name)",
    order: "line_no.asc",
  });
  return { ...entry, lines };
}

async function ownJournal(ctx: Ctx) {
  const entry = await ctx.db.one("journal_entries", { where: { id: uuid(ctx.params.id) } });
  if (!entry) throw new HttpError(404, "not_found");
  return entry;
}

/** Reports need both bounds as real dates, from <= to. */
function range(query: Record<string, string>) {
  const { from, to } = query;
  if (!isDate(from) || !isDate(to) || from > to) throw bad("invalid_date");
  return { from, to };
}

type Row = { account_id: string; code: string; name: string; type: string; opening: number; debit: number; credit: number; closing: number };
const accountOf = (r: Row) => ({ id: r.account_id, code: r.code, name: r.name, type: r.type });

// ---------------------------------------------------------------- routes

export const routes: Route[] = [
  // ---- setup & settings
  {
    method: "POST",
    pattern: "/setup",
    permission: "finance.accounts.manage",
    async run({ db, tenantId }) {
      await db.rpc("seed_chart_of_accounts", { p_tenant: tenantId });
      return (await db.one("finance_settings")) ?? { tenant_id: tenantId };
    },
  },
  {
    method: "GET",
    pattern: "/settings",
    permission: "finance.accounts.read",
    async run({ db, tenantId }) {
      return (await db.one("finance_settings")) ?? { tenant_id: tenantId };
    },
  },
  {
    method: "PATCH",
    pattern: "/settings",
    permission: "finance.accounts.manage",
    async run({ db, body }) {
      const patch: Record<string, string | null> = {};
      for (const key of MAPPING_KEYS) {
        if (body[key] === undefined) continue;
        patch[key] = body[key] === null ? null : uuid(body[key]);
      }
      await assertAccounts(db, Object.values(patch).filter((v): v is string => v !== null));
      const [row] = await db.upsert("finance_settings", { ...patch, updated_at: new Date().toISOString() });
      return row;
    },
  },

  // ---- chart of accounts
  {
    method: "GET",
    pattern: "/accounts",
    permission: "finance.accounts.read",
    async run({ db, query }) {
      const where: Record<string, string | boolean> = {};
      if (query.type) where.type = oneOf(query.type, ACCOUNT_TYPES);
      if (query.active !== undefined) where.is_active = oneOf(query.active, ["true", "false"] as const) === "true";
      const items = await db.select("accounts", { where, order: "code.asc", limit: 1000 });
      return { items, total: items.length };
    },
  },
  {
    method: "POST",
    pattern: "/accounts",
    permission: "finance.accounts.manage",
    async run({ db, body }) {
      const parent_id = body.parent_id ? uuid(body.parent_id) : null;
      if (parent_id) await assertAccounts(db, [parent_id]);
      const [row] = await db.insert("accounts", {
        code: text(body.code, 20),
        name: text(body.name),
        type: oneOf(body.type, ACCOUNT_TYPES),
        parent_id,
        is_active: body.is_active === undefined ? true : body.is_active === true,
      });
      return reply(201, row);
    },
  },
  {
    method: "PATCH",
    pattern: "/accounts/:id",
    permission: "finance.accounts.manage",
    async run({ db, body, params }) {
      const id = uuid(params.id);
      const patch: Record<string, unknown> = {};
      if (body.code !== undefined) patch.code = text(body.code, 20);
      if (body.name !== undefined) patch.name = text(body.name);
      if (body.type !== undefined) patch.type = oneOf(body.type, ACCOUNT_TYPES);
      if (body.is_active !== undefined) patch.is_active = body.is_active === true;
      if (body.parent_id !== undefined) {
        const parent = body.parent_id === null ? null : uuid(body.parent_id);
        if (parent) {
          await assertAccounts(db, [parent]);
          // walk up from the new parent: meeting this account means it would become its own ancestor
          const seen = new Set<string>();
          for (let at: string | null = parent; at; ) {
            if (at === id || seen.has(at)) throw bad("invalid_parent");
            seen.add(at);
            at = (await db.one("accounts", { where: { id: at }, columns: "parent_id" }))?.parent_id ?? null;
          }
        }
        patch.parent_id = parent;
      }
      if (!Object.keys(patch).length) throw bad();
      if (patch.type !== undefined) {
        const current = await db.one("accounts", { where: { id }, columns: "type" });
        if (!current) throw new HttpError(404, "not_found");
        if (current.type !== patch.type && (await db.one("journal_lines", { where: { account_id: id }, columns: "id" }))) {
          throw new HttpError(409, "account_in_use");
        }
      }
      const [row] = await db.update("accounts", { where: { id } }, patch);
      if (!row) throw new HttpError(404, "not_found");
      return row;
    },
  },
  {
    method: "DELETE",
    pattern: "/accounts/:id",
    permission: "finance.accounts.manage",
    async run({ db, params }) {
      try {
        const rows = await db.remove("accounts", { where: { id: uuid(params.id) } });
        if (!rows.length) throw new HttpError(404, "not_found");
      } catch (error: any) {
        // referenced by journal lines, children or the mapping
        if (error?.pg === "23503") throw new HttpError(409, "account_in_use");
        throw error;
      }
      return { ok: true };
    },
  },

  // ---- fiscal years
  {
    method: "GET",
    pattern: "/fiscal-years",
    permission: "finance.journals.read",
    async run({ db }) {
      const items = await db.select("fiscal_years", { order: "start_date.desc" });
      return { items, total: items.length };
    },
  },
  {
    method: "POST",
    pattern: "/fiscal-years",
    permission: "finance.periods.manage",
    async run({ db, body }) {
      const start_date = date(body.start_date);
      const end_date = date(body.end_date);
      if (start_date >= end_date) throw bad("invalid_date");
      const [row] = await db.insert("fiscal_years", { name: text(body.name, 100), start_date, end_date });
      return reply(201, row);
    },
  },
  {
    method: "PATCH",
    pattern: "/fiscal-years/:id",
    permission: "finance.periods.manage",
    async run({ db, body, params }) {
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined) patch.name = text(body.name, 100);
      if (body.status !== undefined) patch.status = oneOf(body.status, ["OPEN", "CLOSED"] as const);
      if (!Object.keys(patch).length) throw bad();
      const [row] = await db.update("fiscal_years", { where: { id: uuid(params.id) } }, patch);
      if (!row) throw new HttpError(404, "not_found");
      return row;
    },
  },

  // ---- journals
  {
    method: "GET",
    pattern: "/journals",
    permission: "finance.journals.read",
    async run({ db, query }) {
      const where: Record<string, string> = {};
      if (query.status) where.status = oneOf(query.status, ["DRAFT", "POSTED", "VOID"] as const);
      if (query.source_type) {
        where.source_type = oneOf(query.source_type, ["MANUAL", "INVOICE", "INVOICE_PAYMENT", "BILL", "BILL_PAYMENT", "REVERSAL"] as const);
      }
      const filter: [string, "gte" | "lte", string][] = [];
      if (query.from) filter.push(["date", "gte", date(query.from)]);
      if (query.to) filter.push(["date", "lte", date(query.to)]);
      return db.page("journal_entries", { where, filter, order: "date.desc,created_at.desc", ...pageParams(query) });
    },
  },
  {
    method: "GET",
    pattern: "/journals/:id",
    permission: "finance.journals.read",
    run: ({ db, params }) => journalWithLines(db, uuid(params.id)),
  },
  {
    method: "POST",
    pattern: "/journals",
    permission: "finance.journals.manage",
    async run({ db, body, tenantId, user }) {
      const entryDate = date(body.date);
      const lines = journalLines(body.lines);
      await assertAccounts(db, lines.map((l) => l.account_id));
      const id = await db.rpc<string>("create_draft_journal", {
        p_tenant: tenantId, p_date: entryDate, p_memo: optText(body.memo), p_source_type: "MANUAL",
        p_source_id: null, p_lines: lines, p_user: user.user_id,
      });
      return reply(201, await journalWithLines(db, id));
    },
  },
  {
    method: "PATCH",
    pattern: "/journals/:id",
    permission: "finance.journals.manage",
    async run(ctx) {
      const { db, body, tenantId } = ctx;
      const entry = await ownJournal(ctx);
      if (entry.source_type !== "MANUAL") throw new HttpError(409, "not_manual");
      if (entry.status !== "DRAFT") throw new HttpError(409, "not_draft");
      const lines = body.lines === undefined ? null : journalLines(body.lines);
      if (lines) await assertAccounts(db, lines.map((l) => l.account_id));
      await db.rpc("save_draft_journal", {
        p_tenant: tenantId,
        p_entry_id: entry.id,
        p_date: body.date === undefined ? entry.date : date(body.date),
        p_memo: body.memo === undefined ? entry.memo : optText(body.memo),
        p_lines: lines,
      });
      return journalWithLines(db, entry.id);
    },
  },
  {
    method: "DELETE",
    pattern: "/journals/:id",
    permission: "finance.journals.manage",
    async run(ctx) {
      const entry = await ownJournal(ctx);
      if (entry.source_type !== "MANUAL") throw new HttpError(409, "not_manual");
      if (entry.status !== "DRAFT") throw new HttpError(409, "not_draft");
      await ctx.db.remove("journal_entries", { where: { id: entry.id } });
      return { ok: true };
    },
  },
  {
    method: "POST",
    pattern: "/journals/:id/post",
    permission: "finance.journals.manage",
    async run(ctx) {
      const entry = await ownJournal(ctx);
      if (entry.source_type !== "MANUAL") throw new HttpError(409, "not_manual");
      await ctx.db.rpc("post_journal", { p_entry_id: entry.id, p_user: ctx.user.user_id });
      return journalWithLines(ctx.db, entry.id);
    },
  },
  {
    method: "POST",
    pattern: "/journals/:id/void",
    permission: "finance.journals.manage",
    async run(ctx) {
      const entryDate = date(ctx.body.date);
      const entry = await ownJournal(ctx);
      // Documents (invoices, bills, payments) are voided through their own endpoints.
      if (entry.source_type !== "MANUAL") throw new HttpError(409, "not_manual");
      const reversal_id = await ctx.db.rpc<string>("reverse_journal", {
        p_entry_id: entry.id, p_date: entryDate, p_user: ctx.user.user_id,
      });
      return { id: entry.id, status: "VOID", reversal_id };
    },
  },

  // ---- reports (debit-positive balances; credit-natural sections are negated)
  {
    method: "GET",
    pattern: "/reports/trial-balance",
    permission: "finance.reports.read",
    async run({ db, query, tenantId }) {
      const { from, to } = range(query);
      const rows = await db.rpc<Row[]>("report_trial_balance", { p_tenant: tenantId, p_from: from, p_to: to });
      return {
        items: rows.map((r) => ({ account: accountOf(r), opening: r.opening, debit: r.debit, credit: r.credit, closing: r.closing })),
      };
    },
  },
  {
    method: "GET",
    pattern: "/reports/general-ledger",
    permission: "finance.reports.read",
    async run({ db, query, tenantId }) {
      const account_id = uuid(query.account_id);
      const { from, to } = range(query);
      const account = await db.one("accounts", { where: { id: account_id }, columns: "id,code,name,type" });
      if (!account) throw new HttpError(404, "not_found");
      const report = await db.rpc("report_general_ledger", { p_tenant: tenantId, p_account: account_id, p_from: from, p_to: to });
      return { account, from, to, ...report };
    },
  },
  {
    method: "GET",
    pattern: "/reports/balance-sheet",
    permission: "finance.reports.read",
    async run({ db, query, tenantId }) {
      const as_of = query.as_of ?? today();
      if (!isDate(as_of)) throw bad("invalid_date");
      // Current profit runs from the start of the fiscal year containing as_of (calendar year when none).
      const year = await db.one("fiscal_years", {
        filter: [["start_date", "lte", as_of], ["end_date", "gte", as_of]], columns: "start_date",
      });
      const current_profit_from: string = year?.start_date ?? `${as_of.slice(0, 4)}-01-01`;
      // `opening` is the balance before current_profit_from, `closing` the balance at as_of.
      const rows = await db.rpc<Row[]>("report_trial_balance", { p_tenant: tenantId, p_from: current_profit_from, p_to: as_of });
      const section = (type: string, sign: 1 | -1) => {
        const items = rows
          .filter((r) => r.type === type && r.closing !== 0)
          .map((r) => ({ account: accountOf(r), balance: sign * r.closing }));
        return { items, total: round(items.reduce((s, i) => s + i.balance, 0)) };
      };
      const assets = section("ASSET", 1);
      const liabilities = section("LIABILITY", -1);
      const equity = section("EQUITY", -1);
      // No year-end closing entries exist, so profit is revenue minus expense, split at the year start.
      const profit = (pick: (r: Row) => number) =>
        round(rows.filter((r) => r.type === "REVENUE").reduce((s, r) => s - pick(r), 0) -
          rows.filter((r) => r.type === "EXPENSE").reduce((s, r) => s + pick(r), 0));
      const retained_profit = profit((r) => r.opening);
      const current_profit = profit((r) => r.closing - r.opening);
      return {
        as_of,
        assets,
        liabilities,
        equity: {
          ...equity, retained_profit, current_profit, current_profit_from,
          total: round(equity.total + retained_profit + current_profit),
        },
      };
    },
  },
  {
    method: "GET",
    pattern: "/reports/profit-loss",
    permission: "finance.reports.read",
    async run({ db, query, tenantId }) {
      const { from, to } = range(query);
      const rows = await db.rpc<Row[]>("report_trial_balance", { p_tenant: tenantId, p_from: from, p_to: to });
      const section = (type: string, sign: 1 | -1) => {
        const items = rows
          .filter((r) => r.type === type && r.debit - r.credit !== 0)
          .map((r) => ({ account: accountOf(r), amount: sign * round(r.debit - r.credit) }));
        return { items, total: round(items.reduce((s, i) => s + i.amount, 0)) };
      };
      const revenue = section("REVENUE", -1);
      const expense = section("EXPENSE", 1);
      return { from, to, revenue, expense, net: round(revenue.total - expense.total) };
    },
  },
];

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
