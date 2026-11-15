import type { CutoffConfig } from "../types";

/** Plain calendar months: period YYYY-MM = the 1st to the last day of that month. */
export const DEFAULT_CUTOFF: CutoffConfig = { mode: "FIXED_DAY", day: 1, starts: {} };

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (period: string) => period.split("-").map(Number) as [number, number];

export function addMonths(period: string, n: number): string {
  const [y, m] = parts(period);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

const daysInMonth = (period: string) => {
  const [y, m] = parts(period);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Last Monday-Friday of the month (public holidays are not known: use `starts` for those). */
function lastWorkday(period: string): string {
  const [y, m] = parts(period);
  for (let d = daysInMonth(period); d >= 1; d--) {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow !== 0 && dow !== 6) return `${period}-${pad(d)}`;
  }
  return `${period}-01`;
}

/** First date (inclusive) that belongs to the period. */
export function periodStart(period: string, cfg: CutoffConfig): string {
  const override = cfg.starts[period];
  if (override) return override;
  if (cfg.mode === "LAST_WORKDAY") return lastWorkday(addMonths(period, -1));
  if (cfg.day <= 1) return `${period}-01`;
  const prev = addMonths(period, -1);
  return `${prev}-${pad(Math.min(cfg.day, daysInMonth(prev)))}`;
}

/** Last date (inclusive) of the period: the day before the next period starts. */
export function periodEnd(period: string, cfg: CutoffConfig): string {
  const [y, m, d] = periodStart(addMonths(period, 1), cfg).split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}-${pad(prev.getUTCDate())}`;
}

/** The period (YYYY-MM) a date belongs to. Start dates are inclusive: a cut-off day opens the next period. */
export function periodOf(date: string, cfg: CutoffConfig): string {
  const month = date.slice(0, 7);
  for (const p of [addMonths(month, 1), month, addMonths(month, -1)]) {
    if (periodStart(p, cfg) <= date) return p;
  }
  return month;
}

/** Local calendar date as YYYY-MM-DD. */
export function todayLocal(): string {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
}
