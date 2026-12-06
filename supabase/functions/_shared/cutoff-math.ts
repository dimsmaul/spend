// Budget months (periods) and the cut-off setting. Shared by the web app and the edge functions,
// so a transaction lands in the same budget month whichever side records it. No imports, no Deno APIs.

/**
 * How a transaction date maps to a "month" (period, YYYY-MM) for budgets.
 * FIXED_DAY: a period starts on `day` of the previous month (day 1 = plain calendar months).
 * LAST_DAY: a period starts on the last day of the previous month (28th to 31st, whatever it has).
 * LAST_WORKDAY: a period starts on the last Monday-Friday of the previous month.
 * `starts` overrides the start date of single periods (holidays, special cases): { "2026-06": "2026-05-29" }.
 */
export type CutoffMode = "FIXED_DAY" | "LAST_DAY" | "LAST_WORKDAY";
const MODES: CutoffMode[] = ["FIXED_DAY", "LAST_DAY", "LAST_WORKDAY"];

export interface CutoffConfig {
  mode: CutoffMode;
  day: number;
  starts: Record<string, string>;
}

/** The `app_settings` row that holds the setting. */
export const CUTOFF_KEY = "cutoff";

/** Plain calendar months: period YYYY-MM = the 1st to the last day of that month. */
export const DEFAULT_CUTOFF: CutoffConfig = { mode: "FIXED_DAY", day: 1, starts: {} };

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (period: string) => period.split("-").map(Number) as [number, number];

/** The stored setting, with anything missing or invalid replaced by the default. */
export function toCutoff(value: unknown): CutoffConfig {
  const v = value as Partial<CutoffConfig> | null | undefined;
  if (!v || typeof v !== "object") return DEFAULT_CUTOFF;
  return {
    mode: MODES.includes(v.mode as CutoffMode) ? v.mode! : "FIXED_DAY",
    day: Number.isInteger(v.day) && v.day! >= 1 && v.day! <= 31 ? v.day! : 1,
    starts: v.starts && typeof v.starts === "object" ? v.starts : {},
  };
}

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
  if (cfg.mode === "LAST_DAY") return `${addMonths(period, -1)}-${pad(daysInMonth(addMonths(period, -1)))}`;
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
