import { describe, expect, it } from "bun:test";
import type { Transaction } from "@/types";
import { periodOf, type CutoffConfig } from "@/features/cutoff";
import {
  DEFAULT_FILTERS,
  LIST_FILTERS,
  activeFilterCount,
  filterTransactions,
  readFilters,
  resolveRange,
  writeFilters,
  type TransactionFilters,
} from "../hooks/transaction-filters";

const CUTOFF_25: CutoffConfig = { mode: "FIXED_DAY", day: 25, starts: {} };
const TODAY = "2026-12-03";
const f = (patch: Partial<TransactionFilters> = {}): TransactionFilters => ({ ...DEFAULT_FILTERS, ...patch });

let n = 0;
const tx = (patch: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  type: "EXPENSE",
  amount: 100,
  category: "Kuliner",
  description: "Makan siang",
  date: "2026-11-30",
  wallet_id: "w1",
  wallet_name: "Dompet A",
  ...patch,
});

describe("resolveRange", () => {
  it("follows the cut-off for budget periods", () => {
    expect(resolveRange(f(), CUTOFF_25, TODAY)).toEqual({ from: "2026-11-25", to: "2026-12-24", period: "2026-12" });
    expect(resolveRange(f({ range: "lastPeriod" }), CUTOFF_25, TODAY)).toEqual({
      from: "2026-10-25",
      to: "2026-11-24",
      period: "2026-11",
    });
  });

  it("counts day ranges back from today, including today", () => {
    expect(resolveRange(f({ range: "7d" }), CUTOFF_25, TODAY)).toEqual({ from: "2026-11-27", to: TODAY });
    expect(resolveRange(f({ range: "30d" }), CUTOFF_25, TODAY)).toEqual({ from: "2026-11-04", to: TODAY });
    expect(resolveRange(f({ range: "year" }), CUTOFF_25, TODAY)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(resolveRange(f({ range: "all" }), CUTOFF_25, TODAY)).toEqual({ from: null, to: null });
  });

  it("takes custom dates as typed, swapped when backwards, open when empty", () => {
    expect(resolveRange(f({ range: "custom", from: "2026-11-10", to: "2026-11-01" }), CUTOFF_25, TODAY)).toEqual({
      from: "2026-11-01",
      to: "2026-11-10",
    });
    expect(resolveRange(f({ range: "custom", from: "2026-11-10" }), CUTOFF_25, TODAY)).toEqual({
      from: "2026-11-10",
      to: null,
    });
  });
});

describe("filterTransactions", () => {
  it("with no filters picks exactly the current budget period, as the dashboard did before", () => {
    const dates = ["2026-11-24", "2026-11-25", "2026-12-03", "2026-12-24", "2026-12-25"];
    const all = dates.map((date) => tx({ date }));
    const picked = filterTransactions(all, f(), resolveRange(f(), CUTOFF_25, TODAY)).map((t) => t.date);
    expect(picked).toEqual(all.filter((t) => periodOf(t.date, CUTOFF_25) === "2026-12").map((t) => t.date));
    expect(picked).toEqual(["2026-11-25", "2026-12-03", "2026-12-24"]);
  });

  it("combines wallet, category, type, amount and text filters", () => {
    const keep = tx({ wallet_id: "w2", category: "Transport", type: "EXPENSE", amount: 50_000, description: "Ojek kantor" });
    const all = [
      keep,
      tx({ wallet_id: "w1", category: "Transport", amount: 50_000, description: "Ojek kantor" }),
      tx({ wallet_id: "w2", category: "Kuliner", amount: 50_000, description: "Ojek kantor" }),
      tx({ wallet_id: "w2", category: "Transport", type: "INCOME", amount: 50_000, description: "Ojek kantor" }),
      tx({ wallet_id: "w2", category: "Transport", amount: 5_000, description: "Ojek kantor" }),
      tx({ wallet_id: "w2", category: "Transport", amount: 50_000, description: "Parkir" }),
    ];
    const filters = f({
      range: "all",
      wallets: ["w2", "w3"],
      categories: ["Transport"],
      type: "EXPENSE",
      min: 10_000,
      max: 100_000,
      q: "  OJEK ",
    });
    expect(filterTransactions(all, filters, { from: null, to: null })).toEqual([keep]);
  });

  it("searches the category and wallet name too", () => {
    const all = [tx({ description: "x", category: "Belanja" }), tx({ description: "y", wallet_name: "Kartu Kredit" })];
    const range = { from: null, to: null };
    expect(filterTransactions(all, f({ q: "belanja" }), range)).toHaveLength(1);
    expect(filterTransactions(all, f({ q: "kredit" }), range)).toHaveLength(1);
  });
});

describe("URL round trip", () => {
  it("keeps every filter and leaves defaults out", () => {
    const filters = f({
      range: "custom",
      from: "2026-11-01",
      to: "2026-11-30",
      wallets: ["w1", "w2"],
      categories: ["Kuliner"],
      type: "INCOME",
      q: "gaji",
      min: 0,
      max: 500,
    });
    expect(readFilters(writeFilters(filters))).toEqual(filters);
    expect(writeFilters(DEFAULT_FILTERS).toString()).toBe("");
    expect(activeFilterCount(filters)).toBe(6);
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
  });

  it("ignores values it doesn't know", () => {
    expect(readFilters(new URLSearchParams("range=decade&type=GIFT&min=abc"))).toEqual(DEFAULT_FILTERS);
  });
});

describe("lists", () => {
  it("open on all dates and keep the page's own params when filters change", () => {
    const base = new URLSearchParams("view=calendar");
    const params = writeFilters({ ...LIST_FILTERS, type: "TRANSFER" }, LIST_FILTERS, base);
    expect(params.toString()).toBe("view=calendar&type=TRANSFER");
    expect(readFilters(new URLSearchParams(), LIST_FILTERS).range).toBe("all");
    expect(activeFilterCount(LIST_FILTERS, LIST_FILTERS)).toBe(0);
    expect(activeFilterCount(DEFAULT_FILTERS, LIST_FILTERS)).toBe(1);
  });

  it("counts a transfer for the wallet it lands in too", () => {
    const transfer = { ...tx({ type: "TRANSFER", wallet_id: "w1" }), to_wallet_id: "w2" } as Transaction;
    const picked = filterTransactions([transfer, tx({ wallet_id: "w3" })], f({ range: "all", wallets: ["w2"] }), {
      from: null,
      to: null,
    });
    expect(picked).toEqual([transfer]);
  });
});
