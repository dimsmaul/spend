/**
 * Minimal in-memory stand-in for the Supabase query builder, used by tests so that API code
 * runs against a real-looking database instead of relying on fake-data fallbacks in production code.
 *
 * Supports: from(table).select/insert/update/delete + eq/neq/in/contains/order/limit/single/maybeSingle,
 * and embedded relations like "wallets!fk(name)" for tables with wallet_id / goal_id.
 * Tables that are not defined behave like a failing request (error result), so APIs that
 * have their own fallbacks keep behaving as they did offline.
 */

type Row = Record<string, any>;
type Tables = Record<string, Row[]>;

const WALLET_IDS = {
  bca: "11111111-1111-1111-1111-111111111111",
  mandiri: "22222222-2222-2222-2222-222222222222",
  gopay: "33333333-3333-3333-3333-333333333333",
  cash: "44444444-4444-4444-4444-444444444444",
};

export function seedTables(): Tables {
  const ts = "2026-11-01T00:00:00.000Z";
  return {
    wallets: [
      { id: WALLET_IDS.bca, name: "BCA", type: "BANK", balance: 14500000, currency: "IDR", icon: "Landmark", account_number: null, goal_ids: ["g1"], is_archived: false, created_at: "2026-01-01T00:00:01Z" },
      { id: WALLET_IDS.mandiri, name: "Mandiri", type: "BANK", balance: 8250000, currency: "IDR", icon: "Landmark", account_number: null, goal_ids: ["g2"], is_archived: false, created_at: "2026-01-01T00:00:02Z" },
      { id: WALLET_IDS.gopay, name: "GoPay", type: "E_WALLET", balance: 750000, currency: "IDR", icon: "Smartphone", account_number: null, goal_ids: [], is_archived: false, created_at: "2026-01-01T00:00:03Z" },
      { id: WALLET_IDS.cash, name: "Tunai / Dompet", type: "CASH", balance: 500000, currency: "IDR", icon: "Banknote", account_number: null, goal_ids: [], is_archived: false, created_at: "2026-01-01T00:00:04Z" },
    ],
    goals: [
      { id: "g1", name: "Dana Darurat 6 Bulan", target_amount: 30000000, current_amount: 18500000, deadline: "2027-05-01", is_emergency_fund: true, wallet_id: WALLET_IDS.bca, icon: null, created_at: "2026-01-01T00:00:01Z" },
      { id: "g2", name: "Liburan Akhir Tahun ke Jepang", target_amount: 15000000, current_amount: 4500000, deadline: "2026-12-20", is_emergency_fund: false, wallet_id: WALLET_IDS.mandiri, icon: null, created_at: "2026-01-01T00:00:02Z" },
    ],
    transactions: [
      { id: "1", type: "EXPENSE", amount: 65000, category: "Kuliner", description: "Makan Siang & Es Kopi", date: "2026-11-08", wallet_id: WALLET_IDS.bca, goal_id: null, receipt_url: null, created_at: ts },
      { id: "2", type: "EXPENSE", amount: 1000000, category: "Investasi", description: "Top up Reksadana", date: "2026-11-07", wallet_id: WALLET_IDS.mandiri, goal_id: "g2", receipt_url: null, created_at: ts },
      { id: "3", type: "INCOME", amount: 15000000, category: "Pendapatan", description: "Gaji Pokok", date: "2026-11-01", wallet_id: WALLET_IDS.mandiri, goal_id: null, receipt_url: null, created_at: ts },
      { id: "4", type: "EXPENSE", amount: 150000, category: "Transport", description: "Bensin Mobil", date: "2026-10-30", wallet_id: WALLET_IDS.cash, goal_id: null, receipt_url: null, created_at: ts },
    ],
    debts: [
      { id: "d1", type: "RECEIVABLE", person_name: "Budi Santoso", amount: 500000, remaining_amount: 500000, due_date: "2026-11-15", status: "UNPAID", wallet_id: WALLET_IDS.bca, notes: "Talangan makan malam bersama", created_at: ts },
      { id: "d2", type: "PAYABLE", person_name: "Cicilan Laptop", amount: 4500000, remaining_amount: 1500000, due_date: "2026-11-20", status: "PARTIALLY_PAID", wallet_id: WALLET_IDS.bca, notes: "Sisa 1 bulan terakhir", created_at: ts },
    ],
    recurring_rules: [
      { id: "r1", name: "Internet IndiHome / Biznet", amount: 450000, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2026-11-15", category: "Tagihan", is_paused: false, wallet_id: WALLET_IDS.bca, created_at: ts },
      { id: "r2", name: "Netflix Premium Family", amount: 186000, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2026-11-20", category: "Tagihan", is_paused: false, wallet_id: WALLET_IDS.gopay, created_at: ts },
      { id: "r3", name: "Spotify Premium", amount: 86000, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2026-11-28", category: "Tagihan", is_paused: true, wallet_id: WALLET_IDS.gopay, created_at: ts },
    ],
    budgets: [],
    categories: [],
    category_rules: [],
    budget_categories: [],
    app_settings: [],
    debt_payments: [],
    goal_transactions: [],
    transaction_inbox: [],
    investment_holdings: [],
    ai_advisor_sessions: [],
    ai_advisor_messages: [],
  };
}

const RELATION_FK: Record<string, string> = { wallets: "wallet_id", goals: "goal_id" };
const DEFAULTS: Record<string, () => Row> = {
  wallets: () => ({ currency: "IDR", balance: 0, is_archived: false, goal_ids: [], account_number: null }),
  goals: () => ({ current_amount: 0, is_emergency_fund: false, wallet_id: null, icon: null, deadline: null }),
  debts: () => ({ notes: null, wallet_id: null }),
  recurring_rules: () => ({ is_paused: false, wallet_id: null }),
  transactions: () => ({ goal_id: null, receipt_url: null }),
};

export interface FakeSupabase {
  tables: Tables;
  from: (table: string) => any;
  /** Make every request to `table` fail with this message (null to clear). */
  failTable: (table: string, message: string | null) => void;
  reset: () => void;
}

export function createFakeSupabase(): FakeSupabase {
  const fake: FakeSupabase = {
    tables: seedTables(),
    from: () => null,
    failTable: () => {},
    reset: () => {},
  };
  const failing = new Map<string, string>();

  fake.reset = () => {
    fake.tables = seedTables();
    failing.clear();
  };
  fake.failTable = (table, message) => {
    if (message === null) failing.delete(table);
    else failing.set(table, message);
  };

  fake.from = (table: string) => {
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: any = null;
    let returning = false;
    let selectCols = "*";
    const filters: Array<(r: Row) => boolean> = [];
    let order: Array<{ col: string; asc: boolean }> = [];
    let limitN: number | null = null;
    let mode: "many" | "single" | "maybe" = "many";

    const execute = (): { data: any; error: any } => {
      if (failing.has(table)) return { data: null, error: { message: failing.get(table) } };
      const rows = fake.tables[table];
      if (!rows) return { data: null, error: { message: `relation "${table}" does not exist` } };

      const embed = (r: Row): Row => {
        const out = { ...r };
        for (const m of selectCols.matchAll(/(\w+)!\w+\(([^)]*)\)/g)) {
          const rel = m[1];
          const fk = RELATION_FK[rel];
          const target = fake.tables[rel]?.find((x) => x.id === r[fk]);
          out[rel] = target ? { name: target.name } : null;
        }
        return out;
      };

      let result: Row[];
      if (op === "insert") {
        const incoming: Row[] = Array.isArray(payload) ? payload : [payload];
        result = incoming.map((p) => {
          const row = {
            ...(DEFAULTS[table]?.() ?? {}),
            id: p.id ?? crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...p,
          };
          rows.push(row);
          return row;
        });
      } else {
        const matched = rows.filter((r) => filters.every((f) => f(r)));
        if (op === "update") {
          matched.forEach((r) => Object.assign(r, payload));
          result = matched;
        } else if (op === "delete") {
          fake.tables[table] = rows.filter((r) => !matched.includes(r));
          result = matched;
        } else {
          result = [...matched];
        }
      }

      if (op === "select") {
        for (const o of [...order].reverse()) {
          result.sort((a, b) => (a[o.col] > b[o.col] ? 1 : a[o.col] < b[o.col] ? -1 : 0) * (o.asc ? 1 : -1));
        }
        if (limitN !== null) result = result.slice(0, limitN);
      }

      if (op !== "select" && !returning) return { data: null, error: null };
      const shaped = result.map(embed);
      if (mode === "many") return { data: shaped, error: null };
      if (shaped.length === 1) return { data: shaped[0], error: null };
      if (shaped.length === 0 && mode === "maybe") return { data: null, error: null };
      return { data: null, error: { message: "JSON object requested, multiple (or no) rows returned" } };
    };

    const q: any = {
      select(cols?: string) {
        if (op !== "select") returning = true;
        if (cols) selectCols = cols;
        return q;
      },
      insert(p: any) { op = "insert"; payload = p; return q; },
      update(p: any) { op = "update"; payload = p; return q; },
      delete() { op = "delete"; return q; },
      eq(col: string, val: any) { filters.push((r) => r[col] === val); return q; },
      neq(col: string, val: any) { filters.push((r) => r[col] !== val); return q; },
      is(col: string, val: any) { filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return q; },
      lte(col: string, val: any) { filters.push((r) => r[col] <= val); return q; },
      gte(col: string, val: any) { filters.push((r) => r[col] >= val); return q; },
      in(col: string, vals: any[]) {
        // "raw_data->>ref" reads a key of a JSON column, like PostgREST.
        const [column, key] = col.split("->>");
        filters.push((r) => vals.includes(key ? r[column]?.[key] : r[column]));
        return q;
      },
      contains(col: string, vals: any[]) {
        filters.push((r) => Array.isArray(r[col]) && vals.every((v) => r[col].includes(v)));
        return q;
      },
      order(col: string, opts?: { ascending?: boolean }) { order.push({ col, asc: opts?.ascending !== false }); return q; },
      limit(n: number) { limitN = n; return q; },
      single() { mode = "single"; return q; },
      maybeSingle() { mode = "maybe"; return q; },
      then(resolve: any, reject: any) { return Promise.resolve(execute()).then(resolve, reject); },
    };
    return q;
  };

  return fake;
}

export const fakeSupabase = createFakeSupabase();
