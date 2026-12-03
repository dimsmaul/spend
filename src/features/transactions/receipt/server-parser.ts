// Smart scan through the `receipt` Edge Function: the AI key stays on the server (saved in the app's
// AI settings). Only the recognised text is sent, never the photo.
import { supabase } from "@/lib/supabase";
import { STANDARD_CATEGORIES, standardizeReceipt } from "./llm-parser";
import type { ScannedReceipt } from "./types";

export const SERVER_PROVIDER = "AI Server";
/** The function refuses longer text. */
const MAX_TEXT = 20_000;
/** Server error codes that have their own wording. */
const KNOWN = ["not_signed_in", "not_allowed", "not_configured", "no_credit", "rate_limited"];

/** Card and account numbers (10+ digits, spaces or dashes allowed) never leave the device. */
export const redactLongDigits = (text: string) => text.replace(/\d(?:[ -]?\d){9,}/g, "[…]");

/** A failure is thrown as a `transactions.serverErrors.<code>` translation key. */
export async function parseReceiptWithServer(rawText: string): Promise<ScannedReceipt> {
  const text = redactLongDigits(rawText.trim()).slice(0, MAX_TEXT);
  const { data, error } = await supabase.functions.invoke("receipt", {
    body: { text, categories: [...STANDARD_CATEGORIES] },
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
