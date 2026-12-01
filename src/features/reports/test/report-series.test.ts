import { describe, expect, test } from "bun:test";
import { DEFAULT_CUTOFF } from "@/features/cutoff/query/cutoff-math";
import type { Transaction } from "@/types";
import {
  categoryTrend,
  expensesBy,
  foldSlices,
  lastPeriods,
  monthlyFlow,
  spendingPace,
} from "../hooks/report-series";

const tx = (date: string, type: string, amount: number, category = "Makan") =>
  ({ date, type, amount, category }) as Transaction;

const data = [
  tx("2026-02-01", "EXPENSE", 10, "Makan"),
  tx("2026-02-03", "EXPENSE", 20, "Transport"),
  tx("2026-03-01", "INCOME", 100),
  tx("2026-03-02", "EXPENSE", 30, "Makan"),
  tx("2026-03-02", "EXPENSE", 5, "Hiburan"),
  tx("2026-03-02", "TRANSFER", 999),
];
const periods = ["2026-02", "2026-03"];

describe("report series", () => {
  test("lists months oldest first, across a year change", () => {
    expect(lastPeriods("2026-01", 3)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });

  test("sums each month and leaves transfers out", () => {
    expect(monthlyFlow(data, periods, DEFAULT_CUTOFF)).toEqual([
      { period: "2026-02", income: 0, expense: 30, net: -30 },
      { period: "2026-03", income: 100, expense: 35, net: 65 },
    ]);
  });

  test("ranks categories and folds the small ones", () => {
    const slices = expensesBy(data, (t) => t.category);
    expect(slices.map((s) => s.name)).toEqual(["Makan", "Transport", "Hiburan"]);
    expect(foldSlices(slices, 1, "Lain")).toEqual([
      { name: "Makan", amount: 40 },
      { name: "Lain", amount: 25 },
    ]);
  });

  test("splits the trend by the top categories of the window", () => {
    const trend = categoryTrend(data, periods, DEFAULT_CUTOFF, 2);
    expect(trend.names).toEqual(["Makan", "Transport"]);
    expect(trend.rows).toEqual([
      { period: "2026-02", c0: 10, c1: 20, other: 0 },
      { period: "2026-03", c0: 30, c1: 0, other: 5 },
    ]);
    expect(trend.hasOther).toBe(true);
  });

  test("runs up spending by day and stops this month at today", () => {
    const pace = spendingPace(data, "2026-03", DEFAULT_CUTOFF, "2026-03-02");
    expect(pace.length).toBe(28);
    expect(pace[0]).toEqual({ day: 1, current: 0, previous: 10 });
    expect(pace[2].current).toBeUndefined();
    expect(pace[2].previous).toBe(30);
    expect(pace[1].current).toBe(35);
  });
});
