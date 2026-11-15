/**
 * How a transaction date maps to a "month" (period, YYYY-MM) for budgets.
 * FIXED_DAY: a period starts on `day` of the previous month (day 1 = plain calendar months).
 * LAST_WORKDAY: a period starts on the last Monday-Friday of the previous month.
 * `starts` overrides the start date of single periods (holidays, special cases): { "2026-06": "2026-05-29" }.
 */
export type CutoffMode = "FIXED_DAY" | "LAST_WORKDAY";

export interface CutoffConfig {
  mode: CutoffMode;
  day: number;
  starts: Record<string, string>;
}
