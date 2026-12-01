import { expect, test } from "bun:test";
import type { Transaction } from "@/types";
import { dailyCashFlow } from "../hooks/daily-cash-flow";

const tx = (date: string, type: string, amount: number) => ({ date, type, amount }) as Transaction;

test("sums each day, fills quiet days and drops days outside the range", () => {
  const series = dailyCashFlow(
    [
      tx("2026-03-01", "EXPENSE", 10),
      tx("2026-03-01", "EXPENSE", 5),
      tx("2026-02-28", "INCOME", 100),
      tx("2026-02-26", "INCOME", 999),
    ],
    3,
    new Date(2026, 2, 1),
  );

  expect(series).toEqual([
    { date: "2026-02-27", income: 0, expense: 0 },
    { date: "2026-02-28", income: 100, expense: 0 },
    { date: "2026-03-01", income: 0, expense: 15 },
  ]);
});
