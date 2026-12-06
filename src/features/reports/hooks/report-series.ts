// The numbers behind the report charts. Months are budget months, so the cut-off day is respected.
import { addMonths, periodEnd, periodOf, periodStart } from "@/features/cutoff/query/cutoff-math";
import type { CutoffConfig } from "@/features/cutoff/types";
import type { Transaction } from "@/types";
import { baseAmount } from "@/features/currency/money";

/** The `count` budget months ending with `current`, oldest first. */
export const lastPeriods = (current: string, count: number) =>
  Array.from({ length: count }, (_, i) => addMonths(current, i - count + 1));

export interface MonthFlow {
  period: string;
  income: number;
  expense: number;
  net: number;
}

export function monthlyFlow(transactions: Transaction[], periods: string[], cutoff: CutoffConfig): MonthFlow[] {
  const rows = new Map(periods.map((period) => [period, { period, income: 0, expense: 0, net: 0 }]));
  for (const tx of transactions) {
    const row = rows.get(periodOf(tx.date.slice(0, 10), cutoff));
    if (!row || tx.type === "TRANSFER") continue;
    if (tx.type === "INCOME") row.income += baseAmount(tx);
    else row.expense += baseAmount(tx);
    row.net = row.income - row.expense;
  }
  return [...rows.values()];
}

export interface Slice {
  name: string;
  amount: number;
}

/** Expenses summed by `key`, biggest first. */
export function expensesBy(transactions: Transaction[], key: (tx: Transaction) => string): Slice[] {
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === "EXPENSE") totals.set(key(tx), (totals.get(key(tx)) ?? 0) + baseAmount(tx));
  }
  return [...totals].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
}

/** Keeps the `top` biggest slices and folds the rest into one called `other`. */
export function foldSlices(slices: Slice[], top: number, other: string): Slice[] {
  if (slices.length <= top) return slices;
  const rest = slices.slice(top).reduce((sum, s) => sum + s.amount, 0);
  return [...slices.slice(0, top), { name: other, amount: rest }];
}

/**
 * Expense per month split by the biggest categories of the whole window. Columns are `c0`, `c1`...
 * in the order of `names`; everything else is added up in `other`.
 */
export function categoryTrend(transactions: Transaction[], periods: string[], cutoff: CutoffConfig, top: number) {
  const inWindow = transactions.filter((tx) => periods.includes(periodOf(tx.date.slice(0, 10), cutoff)));
  const names = expensesBy(inWindow, (tx) => tx.category)
    .slice(0, top)
    .map((s) => s.name);
  const rows = periods.map((period) => {
    const row: Record<string, number | string> = { period, other: 0 };
    names.forEach((_, i) => (row[`c${i}`] = 0));
    for (const tx of inWindow) {
      if (tx.type !== "EXPENSE" || periodOf(tx.date.slice(0, 10), cutoff) !== period) continue;
      const index = names.indexOf(tx.category);
      const column = index === -1 ? "other" : `c${index}`;
      row[column] = (row[column] as number) + baseAmount(tx);
    }
    return row;
  });
  return { names, rows, hasOther: rows.some((row) => (row.other as number) > 0) };
}

const nextDay = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
};

/** Running expense total for each day of a budget month, stopping after `until`. */
function runningExpense(transactions: Transaction[], period: string, cutoff: CutoffConfig, until: string) {
  const byDate = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type === "EXPENSE") {
      const date = tx.date.slice(0, 10);
      byDate.set(date, (byDate.get(date) ?? 0) + baseAmount(tx));
    }
  }
  const totals: number[] = [];
  let total = 0;
  const end = periodEnd(period, cutoff);
  for (let date = periodStart(period, cutoff); date <= end && date <= until; date = nextDay(date)) {
    total += byDate.get(date) ?? 0;
    totals.push(total);
  }
  return totals;
}

/** This month's running expense next to last month's, lined up by day of the month. */
export function spendingPace(transactions: Transaction[], current: string, cutoff: CutoffConfig, today: string) {
  const now = runningExpense(transactions, current, cutoff, today);
  const before = runningExpense(transactions, addMonths(current, -1), cutoff, "9999-12-31");
  return Array.from({ length: Math.max(now.length, before.length) }, (_, i) => ({
    day: i + 1,
    current: now[i],
    previous: before[i],
  }));
}
