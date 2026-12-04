// Asks the real advisor (the `advisor` Edge Function), attaching only what was mentioned.
import { fetchCategoryRulesOrEmpty } from "@/features/categories";
import { fetchCategoryRules } from "@/features/categories/query/rules";
import { fetchBudgets } from "@/features/budgets/query/budgets";
import { fetchDebts } from "@/features/debts/query/debts";
import { fetchGoals } from "@/features/goals/query/goals";
import { fetchInbox } from "@/features/inbox/query/inbox";
import { fetchRecurringRules } from "@/features/recurring/query/recurring";
import { fetchTransactions } from "@/features/transactions/query/transactions";
import { fetchWallets } from "@/features/wallets/query/wallets";
import { supabase } from "@/lib/supabase";
import type { ContextData, Period } from "../domain/context";
import type { MentionKind } from "../domain/mentions";
import { useCurrencyStore } from "@/stores/currencyStore";

/** Reads fresh data, and only for what was mentioned. */
export async function loadContextData(kinds: MentionKind[], period: Period): Promise<ContextData> {
  const wants = (kind: MentionKind) => kinds.includes(kind);
  const [transactions, budgets, wallets, goals, debts, recurring, rules, inbox] = await Promise.all([
    wants("transactions") ? fetchTransactions() : undefined,
    wants("budgets") ? fetchBudgets(period.label) : undefined,
    // Transactions and schedules need wallet names too. The wallet list itself is only sent when mentioned.
    wants("wallets") || wants("transactions") || wants("recurring") || wants("inbox") ? fetchWallets() : undefined,
    wants("goals") ? fetchGoals() : undefined,
    wants("debts") ? fetchDebts() : undefined,
    wants("recurring") ? fetchRecurringRules() : undefined,
    wants("rules") ? fetchCategoryRules() : undefined,
    wants("inbox") ? fetchInbox() : undefined,
  ]);
  return { transactions, budgets, wallets, goals, debts, recurring, rules, inbox, currency: useCurrencyStore.getState().base };
}

/** Server error codes that have their own wording. */
const KNOWN = [
  "not_signed_in",
  "not_allowed",
  "not_configured",
  "message_too_long",
  "context_too_long",
  "no_credit",
  "rate_limited",
  "too_many_images",
  "image_too_large",
  "bad_image",
  "images_unsupported",
];

/** A failure is thrown as an `advisor.errors.<code>` translation key. */
export async function askAdvisor(input: {
  message: string;
  context: string;
  history: { role: "user" | "model"; text: string }[];
  /** Photos as JPEG data URLs. */
  images?: string[];
}): Promise<string> {
  // `actions` tells the server this app can show and run the advisor's changes.
  // The user's category rules help it pick categories for the transactions it adds or imports.
  const categoryRules = (await fetchCategoryRulesOrEmpty()).map(({ category, pattern }) => ({ category, pattern }));
  const { data, error } = await supabase.functions.invoke("advisor", {
    // `version: 2`: it can also run transfers, recurring and category rules, and bulk edits.
    body: { ...input, actions: true, version: 2, ...(categoryRules.length ? { categoryRules } : {}) },
  });
  if (error) {
    // For an HTTP error, `context` is the response.
    const answer = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(`advisor.errors.${KNOWN.includes(answer?.error) ? answer.error : "failed"}`);
  }
  if (typeof data?.reply !== "string") throw new Error("advisor.errors.failed");
  return data.reply;
}
