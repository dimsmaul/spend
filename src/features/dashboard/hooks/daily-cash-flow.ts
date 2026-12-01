import type { Transaction } from "@/types";

export interface DailyCashFlow {
  date: string;
  income: number;
  expense: number;
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Income and expense per day for the last `days` days up to `today`, quiet days included as zero. */
export function dailyCashFlow(transactions: Transaction[], days: number, today = new Date()): DailyCashFlow[] {
  const series = Array.from({ length: days }, (_, i) => ({
    date: isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i))),
    income: 0,
    expense: 0,
  }));
  const byDate = new Map(series.map((day) => [day.date, day]));
  for (const tx of transactions) {
    const day = byDate.get(tx.date.slice(0, 10));
    if (!day) continue;
    if (tx.type === "INCOME") day.income += tx.amount;
    else if (tx.type === "EXPENSE") day.expense += tx.amount;
  }
  return series;
}
