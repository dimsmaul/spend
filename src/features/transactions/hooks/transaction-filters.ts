import { useSearchParams } from "react-router-dom";
import type { Transaction, TransactionType } from "@/types";
import {
  addMonths,
  periodEnd,
  periodOf,
  periodStart,
  todayLocal,
  useCutoff,
  DEFAULT_CUTOFF,
  type CutoffConfig,
} from "@/features/cutoff";
import { baseAmount } from "@/features/currency/money";

export const RANGE_PRESETS = ["period", "lastPeriod", "7d", "30d", "90d", "year", "all", "custom"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export const TYPE_FILTERS = ["ALL", "EXPENSE", "INCOME", "TRANSFER"] as const;
export type TypeFilter = "ALL" | TransactionType;

export interface TransactionFilters {
  range: RangePreset;
  /** Custom range only, YYYY-MM-DD; empty = open-ended. */
  from: string;
  to: string;
  wallets: string[];
  categories: string[];
  type: TypeFilter;
  q: string;
  min: number | null;
  max: number | null;
}

/** Dates are inclusive YYYY-MM-DD; null = open-ended. `period` is set for the budget-period presets. */
export interface DateRange {
  from: string | null;
  to: string | null;
  period?: string;
}

/** The dashboard opens on the current budget period; lists open on everything. */
export const DEFAULT_FILTERS: TransactionFilters = {
  range: "period",
  from: "",
  to: "",
  wallets: [],
  categories: [],
  type: "ALL",
  q: "",
  min: null,
  max: null,
};
export const LIST_FILTERS: TransactionFilters = { ...DEFAULT_FILTERS, range: "all" };

/** The URL keys these filters own; anything else in the URL is left alone. */
const KEYS = ["range", "from", "to", "wallet", "category", "type", "q", "min", "max"];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBefore = (today: string, n: number) => {
  const [y, m, d] = today.split("-").map(Number);
  return iso(new Date(y, m - 1, d - n));
};
const amount = (value: string | null) => (value && Number.isFinite(Number(value)) ? Number(value) : null);

/** Filters from the URL, so a reload or a shared link keeps them. Unknown values fall back to the defaults. */
export function readFilters(params: URLSearchParams, defaults = DEFAULT_FILTERS): TransactionFilters {
  const range = params.get("range") as RangePreset;
  const type = params.get("type") as TypeFilter;
  return {
    range: RANGE_PRESETS.includes(range) ? range : defaults.range,
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    wallets: params.getAll("wallet"),
    categories: params.getAll("category"),
    type: TYPE_FILTERS.includes(type) ? type : defaults.type,
    q: params.get("q") ?? "",
    min: amount(params.get("min")),
    max: amount(params.get("max")),
  };
}

/** The URL query for the filters, on top of `base`'s other params; defaults are left out. */
export function writeFilters(
  f: TransactionFilters,
  defaults = DEFAULT_FILTERS,
  base = new URLSearchParams(),
): URLSearchParams {
  const params = new URLSearchParams(base);
  KEYS.forEach((key) => params.delete(key));
  if (f.range !== defaults.range) params.set("range", f.range);
  if (f.range === "custom") {
    if (f.from) params.set("from", f.from);
    if (f.to) params.set("to", f.to);
  }
  f.wallets.forEach((id) => params.append("wallet", id));
  f.categories.forEach((name) => params.append("category", name));
  if (f.type !== "ALL") params.set("type", f.type);
  if (f.q) params.set("q", f.q);
  if (f.min !== null) params.set("min", String(f.min));
  if (f.max !== null) params.set("max", String(f.max));
  return params;
}

/** How many filters differ from the defaults (the range counts once). */
export function activeFilterCount(f: TransactionFilters, defaults = DEFAULT_FILTERS): number {
  return [
    f.range !== defaults.range,
    f.wallets.length > 0,
    f.categories.length > 0,
    f.type !== "ALL",
    f.q.trim() !== "",
    f.min !== null || f.max !== null,
  ].filter(Boolean).length;
}

/** The dates a preset covers. Budget periods follow the cut-off setting. */
export function resolveRange(f: TransactionFilters, cutoff: CutoffConfig, today: string): DateRange {
  const current = periodOf(today, cutoff);
  switch (f.range) {
    case "period":
    case "lastPeriod": {
      const period = f.range === "period" ? current : addMonths(current, -1);
      return { from: periodStart(period, cutoff), to: periodEnd(period, cutoff), period };
    }
    case "7d":
      return { from: daysBefore(today, 6), to: today };
    case "30d":
      return { from: daysBefore(today, 29), to: today };
    case "90d":
      return { from: daysBefore(today, 89), to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
    case "all":
      return { from: null, to: null };
    case "custom": {
      // A range typed backwards still means the days between the two dates.
      const [from, to] = f.from && f.to && f.from > f.to ? [f.to, f.from] : [f.from, f.to];
      return { from: from || null, to: to || null };
    }
  }
}

export const ALL_DATES: DateRange = { from: null, to: null };

export function filterTransactions(transactions: Transaction[], f: TransactionFilters, range: DateRange): Transaction[] {
  const q = f.q.trim().toLowerCase();
  return transactions.filter((tx) => {
    const day = tx.date.slice(0, 10);
    if (range.from && day < range.from) return false;
    if (range.to && day > range.to) return false;
    // A transfer counts for the wallet it leaves and the one it lands in.
    const toWallet = tx.to_wallet_id;
    if (f.wallets.length && !f.wallets.includes(tx.wallet_id) && !(toWallet && f.wallets.includes(toWallet))) {
      return false;
    }
    if (f.categories.length && !f.categories.includes(tx.category)) return false;
    if (f.type !== "ALL" && tx.type !== f.type) return false;
    // In the base currency, so one threshold works across wallets.
    if (f.min !== null && baseAmount(tx) < f.min) return false;
    if (f.max !== null && baseAmount(tx) > f.max) return false;
    if (q && ![tx.description, tx.category, tx.wallet_name ?? ""].some((s) => s?.toLowerCase().includes(q))) {
      return false;
    }
    return true;
  });
}

/** Transaction filters kept in the URL (other params such as `view` stay), with their date range resolved. */
export function useTransactionFilters(defaults = LIST_FILTERS) {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params, defaults);
  const { data: cutoff } = useCutoff();
  const write = (next: TransactionFilters) =>
    setParams((prev) => writeFilters(next, defaults, prev), { replace: true });
  return {
    filters,
    range: resolveRange(filters, cutoff ?? DEFAULT_CUTOFF, todayLocal()),
    setFilters: (patch: Partial<TransactionFilters>) => write({ ...filters, ...patch }),
    clearFilters: () => write(defaults),
    activeFilters: activeFilterCount(filters, defaults),
    /** Changes with every filter change, to send a paged list back to the start. */
    key: writeFilters(filters, defaults).toString(),
  };
}

/** Category choices: every category used in a transaction, plus the ones set up in Categories. */
export const categoryOptions = (transactions: { category: string }[], names: string[] = []) =>
  [...new Set([...transactions.map((t) => t.category), ...names])].filter(Boolean).sort((a, b) => a.localeCompare(b));
