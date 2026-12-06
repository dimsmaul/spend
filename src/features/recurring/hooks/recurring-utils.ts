import type { I18nContextType } from "@/i18n/types";
import type { Transaction } from "@/types";
import type { RecurringRule } from "../types";
import { occurrenceAt, todayLocal } from "../query/recurring";
import type { RecurringFormValues } from "../validation/recurring-schemas";

type Interval = RecurringRule["interval"];

/** Amount normalised to a monthly figure so weekly / yearly rules are not summed raw. */
export function monthlyAmount(amount: number, interval: Interval): number {
  if (interval === "WEEKLY") return (amount * 52) / 12;
  if (interval === "YEARLY") return amount / 12;
  return amount;
}

/** First occurrence of the schedule strictly after `today`, so the runner never back-posts old months. */
export function firstOccurrenceAfter(start: string, interval: Interval, today: string = todayLocal()): string {
  let k = 1;
  // a MAX bound keeps a bad date from looping forever
  while (occurrenceAt(start, interval, k) <= today && k < 5000) k += 1;
  return occurrenceAt(start, interval, k);
}

/**
 * Form values that make a transaction recurring. The transaction itself counts as the first occurrence, so the
 * schedule starts one interval later (never in the past): starting on its own date would post a duplicate at once.
 */
export function recurringValuesFromTransaction(
  tx: Transaction,
  interval: Interval = "MONTHLY",
  today: string = todayLocal()
): RecurringFormValues {
  return {
    name: tx.description.trim() || tx.category,
    amount: String(tx.amount),
    category: tx.category,
    type: tx.type,
    interval,
    wallet_id: tx.wallet_id,
    to_wallet_id: tx.type === "TRANSFER" ? tx.to_wallet_id || "" : "",
    admin_fee: tx.type === "TRANSFER" && tx.admin_fee ? String(tx.admin_fee) : "",
    next_due_date: firstOccurrenceAfter(tx.date || today, interval, today),
  };
}

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  t(e instanceof Error ? e.message : "common.somethingWrong");
