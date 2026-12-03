import { expect, test } from "bun:test";
import type { Transaction } from "@/types";
import { cashFlowSeries } from "../hooks/daily-cash-flow";

const tx = (date: string, type: string, amount: number) => ({ date, type, amount }) as Transaction;

test("sums each day, fills quiet days and drops days outside the range", () => {
  const series = cashFlowSeries(
    [
      tx("2026-03-01", "EXPENSE", 10),
      tx("2026-03-01", "EXPENSE", 5),
      tx("2026-02-28", "INCOME", 100),
      tx("2026-02-28", "TRANSFER", 7),
      tx("2026-02-26", "INCOME", 999),
    ],
    { from: "2026-02-27", to: "2026-03-01" },
  );

  expect(series).toEqual({
    bucket: "day",
    points: [
      { date: "2026-02-27", income: 0, expense: 0 },
      { date: "2026-02-28", income: 100, expense: 0 },
      { date: "2026-03-01", income: 0, expense: 15 },
    ],
  });
});

test("long ranges are shown per month", () => {
  const series = cashFlowSeries([tx("2026-01-15", "INCOME", 3), tx("2026-03-02", "EXPENSE", 4)], {
    from: "2026-01-01",
    to: "2026-12-31",
  });
  expect(series.bucket).toBe("month");
  expect(series.points).toHaveLength(12);
  expect(series.points[0]).toEqual({ date: "2026-01", income: 3, expense: 0 });
  expect(series.points[2]).toEqual({ date: "2026-03", income: 0, expense: 4 });
});

test("an open range runs from the first to the last transaction, and is empty without any", () => {
  const series = cashFlowSeries([tx("2026-05-03", "EXPENSE", 1), tx("2026-05-01", "INCOME", 2)], {
    from: null,
    to: null,
  });
  expect(series.points.map((p) => p.date)).toEqual(["2026-05-01", "2026-05-02", "2026-05-03"]);
  expect(cashFlowSeries([], { from: null, to: null }).points).toEqual([]);
});
