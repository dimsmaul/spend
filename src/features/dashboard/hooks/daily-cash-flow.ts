import type { Transaction } from "@/types";
import { baseAmount } from "@/features/currency/money";

export interface CashFlowPoint {
  /** YYYY-MM-DD for days, YYYY-MM for months. */
  date: string;
  income: number;
  expense: number;
}

export interface CashFlowSeries {
  bucket: "day" | "month";
  points: CashFlowPoint[];
}

/** Ranges longer than this are shown per month, so a year or "all time" stays readable. */
export const MAX_DAILY_DAYS = 100;

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * Income and expense per day (or per month for long ranges) from `from` to `to`, quiet ones included
 * as zero. An open end takes the first or last transaction's date. Transfers are left out.
 */
export function cashFlowSeries(
  transactions: Transaction[],
  range: { from: string | null; to: string | null },
): CashFlowSeries {
  const days = transactions.map((tx) => tx.date.slice(0, 10)).sort();
  const from = range.from ?? days[0];
  const to = range.to ?? days.at(-1);
  if (!from || !to || from > to) return { bucket: "day", points: [] };

  const span = Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;
  const bucket = span > MAX_DAILY_DAYS ? "month" : "day";
  const key = (day: string) => (bucket === "month" ? day.slice(0, 7) : day);

  const points = new Map<string, CashFlowPoint>();
  for (let d = toDate(from); isoDay(d) <= to; d.setDate(d.getDate() + 1)) {
    const k = key(isoDay(d));
    if (!points.has(k)) points.set(k, { date: k, income: 0, expense: 0 });
  }
  for (const tx of transactions) {
    const point = points.get(key(tx.date.slice(0, 10)));
    if (!point) continue;
    if (tx.type === "INCOME") point.income += baseAmount(tx);
    else if (tx.type === "EXPENSE") point.expense += baseAmount(tx);
  }
  return { bucket, points: [...points.values()] };
}
