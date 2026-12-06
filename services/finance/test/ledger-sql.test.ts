import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

const db = new PGlite();
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const USER = "11111111-1111-1111-1111-111111111111";

const q = async (sql: string, params: unknown[] = []) => (await db.query<any>(sql, params)).rows;
/** The message of the SQL exception a statement raises. */
const refused = async (sql: string, params: unknown[] = []) => {
  try {
    await db.query(sql, params);
  } catch (error: any) {
    return error.message as string;
  }
  return null;
};

let cash: string, sales: string, expense: string;
let otherTenantAccount: string;

const account = async (tenant: string, code: string) =>
  (await q("select id from accounts where tenant_id = $1 and code = $2", [tenant, code]))[0].id as string;

const draft = async (date: string, lines: [string, number, number][], tenant = A) => {
  const json = JSON.stringify(lines.map(([account_id, debit, credit]) => ({ account_id, debit, credit })));
  return (await q("select create_draft_journal($1, $2, 'test', 'MANUAL', null, $3::jsonb, $4) as id", [tenant, date, json, USER]))[0].id as string;
};
const post = (id: string) => q("select post_journal($1, $2)", [id, USER]);

beforeAll(async () => {
  await db.exec(readFileSync(new URL("../supabase/migrations/0001_ledger.sql", import.meta.url), "utf8"));
  await q("select seed_chart_of_accounts($1)", [A]);
  await q("select seed_chart_of_accounts($1)", [B]);
  await q("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'FY 2026', '2026-01-01', '2026-12-31')", [A]);
  await q("insert into fiscal_years (tenant_id, name, start_date, end_date, status) values ($1, 'FY 2025', '2025-01-01', '2025-12-31', 'CLOSED')", [A]);
  cash = await account(A, "1-1100");
  sales = await account(A, "4-1000");
  expense = await account(A, "6-1000");
  otherTenantAccount = await account(B, "1-1100");
});

describe("seed_chart_of_accounts", () => {
  it("creates a chart and fills the whole mapping", async () => {
    const [{ n }] = await q("select count(*)::int n from accounts where tenant_id = $1", [A]);
    expect(n).toBeGreaterThanOrEqual(30);
    const [s] = await q("select * from finance_settings where tenant_id = $1", [A]);
    for (const key of Object.keys(s).filter((k) => k.endsWith("_account_id"))) expect(s[key]).not.toBeNull();
    const [ppn] = await q("select a.code from finance_settings s join accounts a on a.id = s.ppn_output_account_id where s.tenant_id = $1", [A]);
    expect(ppn.code).toBe("2-1200");
  });

  it("is idempotent and keeps a changed mapping", async () => {
    await q("update finance_settings set ar_account_id = $2 where tenant_id = $1", [A, cash]);
    const [{ before }] = await q("select count(*)::int before from accounts where tenant_id = $1", [A]);
    await q("select seed_chart_of_accounts($1)", [A]);
    const [{ after }] = await q("select count(*)::int after from accounts where tenant_id = $1", [A]);
    expect(after).toBe(before);
    expect((await q("select ar_account_id from finance_settings where tenant_id = $1", [A]))[0].ar_account_id).toBe(cash);
    await q("update finance_settings set ar_account_id = $2 where tenant_id = $1", [A, await account(A, "1-1300")]);
  });
});

describe("post_journal", () => {
  it("posts a balanced entry in an open year and numbers it", async () => {
    const id = await draft("2026-03-01", [[cash, 100000, 0], [sales, 0, 100000]]);
    await post(id);
    const [e] = await q("select status, number, posted_at from journal_entries where id = $1", [id]);
    expect(e.status).toBe("POSTED");
    expect(e.number).toMatch(/^JV-2026-\d{4}$/);
    expect(e.posted_at).not.toBeNull();
  });

  it("refuses unbalanced, too few lines, zero totals", async () => {
    const unbalanced = await draft("2026-03-01", [[cash, 100, 0], [sales, 0, 90]]);
    expect(await refused("select post_journal($1, $2)", [unbalanced, USER])).toBe("journal_unbalanced");
    const one = await draft("2026-03-01", [[cash, 100, 0]]);
    expect(await refused("select post_journal($1, $2)", [one, USER])).toBe("journal_too_few_lines");
    const none = await draft("2026-03-01", []);
    expect(await refused("select post_journal($1, $2)", [none, USER])).toBe("journal_too_few_lines");
  });

  it("refuses a line with both sides or neither (constraint)", async () => {
    expect(await refused("select create_draft_journal($1, '2026-03-01', null, 'MANUAL', null, $2::jsonb, $3)",
      [A, JSON.stringify([{ account_id: cash, debit: 5, credit: 5 }]), USER])).not.toBeNull();
    expect(await refused("select create_draft_journal($1, '2026-03-01', null, 'MANUAL', null, $2::jsonb, $3)",
      [A, JSON.stringify([{ account_id: cash, debit: 0, credit: 0 }]), USER])).not.toBeNull();
  });

  it("refuses a date in a closed year or outside every fiscal year", async () => {
    const closed = await draft("2025-06-01", [[cash, 10, 0], [sales, 0, 10]]);
    expect(await refused("select post_journal($1, $2)", [closed, USER])).toBe("period_closed");
    const absent = await draft("2030-01-01", [[cash, 10, 0], [sales, 0, 10]]);
    expect(await refused("select post_journal($1, $2)", [absent, USER])).toBe("period_closed");
  });

  it("refuses an inactive account", async () => {
    const dormant = await account(A, "7-2000");
    await q("update accounts set is_active = false where id = $1", [dormant]);
    const id = await draft("2026-03-01", [[cash, 10, 0], [dormant, 0, 10]]);
    expect(await refused("select post_journal($1, $2)", [id, USER])).toBe("account_inactive");
    await q("update accounts set is_active = true where id = $1", [dormant]);
  });

  it("refuses another tenant's account", async () => {
    const id = await draft("2026-03-01", [[cash, 10, 0], [otherTenantAccount, 0, 10]]);
    expect(await refused("select post_journal($1, $2)", [id, USER])).toBe("account_not_found");
  });

  it("posts only drafts", async () => {
    const id = await draft("2026-03-02", [[cash, 10, 0], [sales, 0, 10]]);
    await post(id);
    expect(await refused("select post_journal($1, $2)", [id, USER])).toBe("not_draft");
    expect(await refused("select post_journal(gen_random_uuid(), $1)", [USER])).toBe("not_found");
  });
});

describe("create_posted_journal and numbering", () => {
  it("inserts and posts in one go", async () => {
    const lines = JSON.stringify([{ account_id: cash, debit: 50, credit: 0 }, { account_id: sales, debit: 0, credit: 50 }]);
    const [{ id }] = await q("select create_posted_journal($1, '2026-04-01', 'm', 'INVOICE', gen_random_uuid(), $2::jsonb, $3) as id", [A, lines, USER]);
    const [e] = await q("select status, source_type from journal_entries where id = $1", [id]);
    expect(e).toEqual({ status: "POSTED", source_type: "INVOICE" });
  });

  it("numbers per tenant and year, in sequence", async () => {
    expect((await q("select next_number($1, 'X', 2026) n", [A]))[0].n).toBe("X-2026-0001");
    expect((await q("select next_number($1, 'X', 2026) n", [A]))[0].n).toBe("X-2026-0002");
    expect((await q("select next_number($1, 'X', 2027) n", [A]))[0].n).toBe("X-2027-0001");
    expect((await q("select next_number($1, 'X', 2026) n", [B]))[0].n).toBe("X-2026-0001");
  });

  it("numbers posted journals by the entry's year", async () => {
    await q("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'FY 2027', '2027-01-01', '2027-12-31')", [B]);
    await q("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'FY 2026', '2026-01-01', '2026-12-31')", [B]);
    const a = await draft("2026-05-01", [[otherTenantAccount, 1, 0], [await account(B, "4-1000"), 0, 1]], B);
    const b = await draft("2027-05-01", [[otherTenantAccount, 1, 0], [await account(B, "4-1000"), 0, 1]], B);
    await post(a);
    await post(b);
    expect((await q("select number from journal_entries where id = $1", [a]))[0].number).toBe("JV-2026-0001");
    expect((await q("select number from journal_entries where id = $1", [b]))[0].number).toBe("JV-2027-0001");
  });
});

describe("reverse_journal", () => {
  it("posts a swapped REVERSAL and voids the original", async () => {
    const id = await draft("2026-06-01", [[cash, 700, 0], [sales, 0, 700]]);
    await post(id);
    const [{ r }] = await q("select reverse_journal($1, '2026-06-15', $2) r", [id, USER]);
    const [orig] = await q("select status from journal_entries where id = $1", [id]);
    const [rev] = await q("select status, source_type, reversal_of, source_id from journal_entries where id = $1", [r]);
    expect(orig.status).toBe("VOID");
    expect(rev).toEqual({ status: "POSTED", source_type: "REVERSAL", reversal_of: id, source_id: id });
    const lines = await q("select account_id, debit::float d, credit::float c from journal_lines where entry_id = $1 order by line_no", [r]);
    expect(lines).toEqual([{ account_id: cash, d: 0, c: 700 }, { account_id: sales, d: 700, c: 0 }]);
  });

  it("reverses only POSTED entries", async () => {
    const id = await draft("2026-06-01", [[cash, 7, 0], [sales, 0, 7]]);
    expect(await refused("select reverse_journal($1, '2026-06-15', $2)", [id, USER])).toBe("not_posted");
    await post(id);
    await q("select reverse_journal($1, '2026-06-15', $2)", [id, USER]);
    expect(await refused("select reverse_journal($1, '2026-06-15', $2)", [id, USER])).toBe("not_posted");
  });

  it("refuses when the reversal date is in a closed period", async () => {
    const id = await draft("2026-06-01", [[cash, 7, 0], [sales, 0, 7]]);
    await post(id);
    expect(await refused("select reverse_journal($1, '2025-06-15', $2)", [id, USER])).toBe("period_closed");
    expect((await q("select status from journal_entries where id = $1", [id]))[0].status).toBe("POSTED");
  });
});

describe("immutability", () => {
  let posted: string;
  beforeAll(async () => {
    posted = await draft("2026-07-01", [[cash, 5, 0], [sales, 0, 5]]);
    await post(posted);
  });

  it("freezes lines of a POSTED entry", async () => {
    expect(await refused("update journal_lines set debit = 6 where entry_id = $1 and debit > 0", [posted])).toBe("journal_immutable");
    expect(await refused("delete from journal_lines where entry_id = $1", [posted])).toBe("journal_immutable");
    expect(await refused("insert into journal_lines (entry_id, tenant_id, line_no, account_id, debit) values ($1, $2, 9, $3, 1)", [posted, A, cash])).toBe("journal_immutable");
  });

  it("lets a POSTED entry only become VOID", async () => {
    expect(await refused("update journal_entries set memo = 'x' where id = $1", [posted])).toBe("journal_immutable");
    expect(await refused("update journal_entries set date = '2026-07-02' where id = $1", [posted])).toBe("journal_immutable");
    expect(await refused("update journal_entries set status = 'DRAFT' where id = $1", [posted])).toBe("journal_immutable");
    expect(await refused("delete from journal_entries where id = $1", [posted])).toBe("journal_immutable");
  });

  it("never changes a VOID entry", async () => {
    await q("select reverse_journal($1, '2026-07-02', $2)", [posted, USER]);
    expect(await refused("update journal_entries set status = 'POSTED' where id = $1", [posted])).toBe("journal_immutable");
    expect(await refused("update journal_entries set memo = 'x' where id = $1", [posted])).toBe("journal_immutable");
  });

  it("still lets a DRAFT be edited and deleted with its lines", async () => {
    const id = await draft("2026-07-01", [[cash, 5, 0], [sales, 0, 5]]);
    await q("select save_draft_journal($1, $2, '2026-07-03', 'new', $3::jsonb)", [A, id, JSON.stringify([{ account_id: cash, debit: 9, credit: 0 }, { account_id: sales, debit: 0, credit: 9 }])]);
    expect((await q("select sum(debit)::float s from journal_lines where entry_id = $1", [id]))[0].s).toBe(9);
    await q("delete from journal_entries where id = $1", [id]);
    expect((await q("select count(*)::int n from journal_lines where entry_id = $1", [id]))[0].n).toBe(0);
  });

  it("save_draft_journal refuses another tenant and non-drafts", async () => {
    expect(await refused("select save_draft_journal($1, $2, '2026-07-03', 'x', null)", [B, posted])).toBe("not_found");
    const done = await draft("2026-07-01", [[cash, 5, 0], [sales, 0, 5]]);
    await post(done);
    expect(await refused("select save_draft_journal($1, $2, '2026-07-03', 'x', null)", [A, done])).toBe("not_draft");
  });
});

describe("fiscal years", () => {
  it("refuses overlap within a tenant, allows it across tenants", async () => {
    const insert = (tenant: string, start: string, end: string) =>
      refused("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'x', $2, $3)", [tenant, start, end]);
    expect(await insert(A, "2026-12-31", "2027-12-30")).toBe("fiscal_year_overlap"); // touches the last day
    expect(await insert(A, "2026-03-01", "2026-04-01")).toBe("fiscal_year_overlap"); // inside
    expect(await insert(A, "2025-06-01", "2026-02-01")).toBe("fiscal_year_overlap"); // straddles
    expect(await insert(A, "2027-01-01", "2027-12-31")).toBeNull(); // adjacent is fine
    expect(await insert(B, "2028-01-01", "2028-12-31")).toBeNull();
  });

  it("refuses an update that makes years overlap, and start >= end", async () => {
    expect(await refused("update fiscal_years set end_date = '2027-06-01' where tenant_id = $1 and name = 'FY 2026'", [A])).toBe("fiscal_year_overlap");
    expect(await refused("insert into fiscal_years (tenant_id, name, start_date, end_date) values ($1, 'x', '2040-01-01', '2040-01-01')", [A])).not.toBeNull();
  });
});

describe("reports", () => {
  it("trial balance sums to zero and VOID cancels its REVERSAL", async () => {
    const rows = await q("select * from report_trial_balance($1, '2026-01-01', '2026-12-31')", [A]);
    const sum = (k: string) => rows.reduce((s: number, r: any) => s + Number(r[k]), 0);
    expect(sum("debit")).toBeCloseTo(sum("credit"), 2);
    expect(sum("closing")).toBeCloseTo(0, 2);
    expect(sum("opening")).toBeCloseTo(0, 2);
    // Cash: 100000 + 10 + 50, voided 700/7/5 net to 0, plus the still-posted 7 (closed-period reversal
    // refused) and 5 (save_draft test). DRAFTs are not counted.
    const cashRow = rows.find((r: any) => r.code === "1-1100");
    expect(Number(cashRow.closing)).toBe(100000 + 10 + 50 + 7 + 5);
  });

  it("splits opening from the period and computes a running general ledger", async () => {
    const tb = await q("select * from report_trial_balance($1, '2026-04-01', '2026-12-31')", [A]);
    const c = tb.find((r: any) => r.code === "1-1100");
    expect(Number(c.opening)).toBe(100010); // 100000 + 10 before April
    const [{ gl }] = await q("select report_general_ledger($1, $2, '2026-04-01', '2026-12-31') gl", [A, cash]);
    expect(Number(gl.opening)).toBe(100010);
    expect(Number(gl.items.at(-1).balance)).toBe(Number(c.closing));
  });
});

describe("RLS", () => {
  it("is enabled on every table", async () => {
    const rows = await q("select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity");
    expect(rows).toEqual([]);
  });
});
