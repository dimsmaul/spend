// Smart scan through the `receipt` Edge Function: the AI key stays on the server (saved in the app's
// AI settings). Only the recognised text is sent, never the photo.
import { fetchCategoryRulesOrEmpty } from "@/features/categories";
import { supabase } from "@/lib/supabase";
import { STANDARD_CATEGORIES, standardizeReceipt } from "./llm-parser";
import type { ScannedReceipt } from "./types";

export const SERVER_PROVIDER = "AI Server";
/** The function refuses longer text. */
const MAX_TEXT = 20_000;
/** Server error codes that have their own wording. */
const KNOWN = ["not_signed_in", "not_allowed", "not_configured", "no_credit", "rate_limited"];

const LEADING_DATE = /^(?:\d{4}-\d{2}-\d{2}|\d{2}-\d{2}-\d{4})/;

/**
 * Card and account numbers (10+ digits, spaces or dashes allowed) never leave the device. A run that
 * starts with a date ("2026-11-02 10") keeps the date; the rest of the run is checked on its own.
 */
export const redactLongDigits = (text: string): string =>
  text.replace(/\d(?:[ -]?\d){9,}/g, (run) => {
    const date = LEADING_DATE.exec(run)?.[0];
    return date ? date + redactLongDigits(run.slice(date.length)) : "[…]";
  });

/** A failure is thrown as a `transactions.serverErrors.<code>` translation key. */
export async function parseReceiptWithServer(rawText: string): Promise<ScannedReceipt> {
  const text = redactLongDigits(rawText.trim()).slice(0, MAX_TEXT);
  // The user's category rules go along as hints (the server keeps those of the standard categories).
  const rules = (await fetchCategoryRulesOrEmpty()).map(({ category, pattern }) => ({ category, pattern }));
  const { data, error } = await supabase.functions.invoke("receipt", {
    body: { text, categories: [...STANDARD_CATEGORIES], ...(rules.length ? { rules } : {}) },
  });
  if (error) {
    // For an HTTP error, `context` is the response.
    const answer = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(`transactions.serverErrors.${KNOWN.includes(answer?.error) ? answer.error : "failed"}`);
  }
  if (!data?.receipt || typeof data.receipt !== "object" || Array.isArray(data.receipt)) {
    throw new Error("transactions.serverErrors.failed");
  }
  return standardizeReceipt(data.receipt, rawText, SERVER_PROVIDER);
}
