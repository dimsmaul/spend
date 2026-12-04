// Smart receipt scan: turns the text read from a receipt (never the photo) into fields.
// Kept free of Deno APIs so it can be tested anywhere.
import { createGate, fail, reply, type Deps } from "../_shared/gate.ts";
import { readRules } from "../_shared/category-rules.ts";
import { extractReceipt, readCategories } from "../_shared/receipt-ai.ts";

export const MAX_TEXT = 20_000;

export function createHandler(deps: Deps) {
  return createGate(deps, async (body, ai) => {
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) return fail(400, "empty_message");
    if (text.length > MAX_TEXT) return fail(400, "message_too_long");

    const categories = readCategories(body?.categories);
    const receipt = await extractReceipt(deps, ai, { text }, categories, readRules(body?.rules, categories));
    // The app checks every field again before showing it.
    return receipt instanceof Response ? receipt : reply(200, { receipt });
  });
}
