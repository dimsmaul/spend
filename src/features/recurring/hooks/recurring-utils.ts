import type { I18nContextType } from "@/i18n/types";
import type { RecurringRule } from "../types";

type Interval = RecurringRule["interval"];

/** Amount normalised to a monthly figure so weekly / yearly rules are not summed raw. */
export function monthlyAmount(amount: number, interval: Interval): number {
  if (interval === "WEEKLY") return (amount * 52) / 12;
  if (interval === "YEARLY") return amount / 12;
  return amount;
}

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  t(e instanceof Error ? e.message : "common.somethingWrong");
