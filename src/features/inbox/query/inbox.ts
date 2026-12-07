import { supabase } from "@/lib/supabase";
import { createTransaction } from "@/features/transactions/query/transactions";
import { fail } from "@/lib/api/atomic";
import type { TransactionType } from "@/types";
import { INCOME_CATEGORIES } from "@/constants/categories";
import { categoryFor, createMatcher, fetchCategoryRulesOrEmpty } from "@/features/categories";
import type { BcaStatement } from "../import/bca-statement";
import type { InboxItem, InboxSource } from "../types";

const INBOX_SELECT = "*, wallets!transaction_inbox_wallet_id_fkey(name)";

function mapInboxItem(item: any): InboxItem {
  return {
    id: item.id,
    source: item.source,
    type: item.raw_data?.type === "INCOME" ? "INCOME" : "EXPENSE",
    description: item.description,
    amount: Number(item.amount),
    date: item.date,
    category: item.category,
    wallet_id: item.wallet_id,
    wallet_name: item.wallets?.name || "",
    status: item.status,
    confidence_score: item.confidence_score ? Number(item.confidence_score) : undefined,
    created_at: item.created_at,
    // Set on drafts that came from a chat bot / a shared receipt.
    photo: typeof item.raw_data?.photo === "string" ? item.raw_data.photo : null,
    date_guessed: item.raw_data?.date_guessed === true,
  };
}

export async function fetchInbox(): Promise<InboxItem[]> {
  const { data, error } = await supabase
    .from("transaction_inbox")
    .select(INBOX_SELECT)
    .eq("status", "PENDING")
    .is("discarded_at", null)
    .order("date", { ascending: false });
  if (error) fail(error);
  return (data || []).map(mapInboxItem);
}

export async function createInboxItem(item: {
  source: InboxSource;
  description: string;
  amount: number;
  date?: string;
  category?: string;
  wallet_id?: string;
  confidence_score?: number;
  raw_data?: Record<string, unknown>;
}): Promise<InboxItem> {
  const { data, error } = await supabase
    .from("transaction_inbox")
    .insert({
      source: item.source,
      description: item.description,
      amount: item.amount,
      date: item.date || new Date().toISOString().split("T")[0],
      category: item.category || "Lainnya",
      wallet_id: item.wallet_id || null,
      status: "PENDING",
      confidence_score: item.confidence_score || null,
      raw_data: item.raw_data || null,
    })
    .select(INBOX_SELECT)
    .single();
  if (error) fail(error);
  return mapInboxItem(data);
}

/** Drafts typed or proposed elsewhere (the advisor), in one insert; each keeps its type in raw_data. */
export async function createInboxItems(
  items: { type: "INCOME" | "EXPENSE"; description: string; amount: number; date: string; category: string; wallet_id: string }[],
  source: InboxSource = "MANUAL"
): Promise<number> {
  if (items.length === 0) return 0;
  const { error } = await supabase.from("transaction_inbox").insert(
    items.map(({ type, ...item }) => ({ ...item, source, status: "PENDING", raw_data: { type } }))
  );
  if (error) fail(error);
  return items.length;
}

/**
 * Changes a PENDING draft before it is approved. The type lives in raw_data, so it is merged into
 * what is there. Throws when the draft is gone or already handled.
 */
export async function updateInboxItem(
  id: string,
  patch: { category?: string; wallet_id?: string; date?: string; description?: string; type?: "INCOME" | "EXPENSE" }
): Promise<void> {
  const { type, ...columns } = patch;
  let raw: Record<string, unknown> | undefined;
  if (type) {
    const { data, error } = await supabase.from("transaction_inbox").select("raw_data").eq("id", id).maybeSingle();
    if (error) fail(error);
    raw = { ...(data?.raw_data ?? {}), type };
  }
  const { data, error } = await supabase
    .from("transaction_inbox")
    .update({ ...columns, ...(raw ? { raw_data: raw } : {}) })
    .eq("id", id)
    .eq("status", "PENDING")
    .select("id");
  if (error) fail(error);
  if (!data || data.length === 0) throw new Error("inbox.errors.notPending");
}

const OTHER_INCOME = INCOME_CATEGORIES.find((c) => c.id === "other")!.name;

/**
 * Puts a parsed statement in the inbox as drafts, in one insert. Rows imported before (in any
 * status, approved or discarded too) are skipped, so the same statement can be picked twice.
 * Each draft's category comes from the first matching category rule (see the categories feature).
 */
export async function importStatement(
  statement: BcaStatement,
  walletId: string
): Promise<{ added: number; skipped: number }> {
  const ref = (index: number) => `bca:${statement.accountLast4}:${statement.period}:${index}`;
  const refs = statement.rows.map((row) => ref(row.index));
  const { data: existing, error: readError } = await supabase
    .from("transaction_inbox")
    .select("raw_data")
    .in("raw_data->>ref", refs);
  if (readError) fail(readError);
  const known = new Set((existing || []).map((row: any) => row.raw_data?.ref));

  const fresh = statement.rows.filter((row) => !known.has(ref(row.index)));
  if (fresh.length) {
    // The first matching category rule decides; without one the old defaults stay.
    const matcher = createMatcher(await fetchCategoryRulesOrEmpty());
    const { error } = await supabase.from("transaction_inbox").insert(
      fresh.map((row) => ({
        source: "BANK_PDF",
        description: row.description,
        amount: row.amount,
        date: row.date,
        category: categoryFor(matcher, row.description) ?? (row.type === "INCOME" ? OTHER_INCOME : "Lainnya"),
        wallet_id: walletId,
        status: "PENDING",
        raw_data: { ref: ref(row.index), type: row.type, lines: row.lines },
      }))
    );
    if (error) fail(error);
  }
  return { added: fresh.length, skipped: statement.rows.length - fresh.length };
}

/** Move a PENDING inbox row to `status`; throws when it is gone or already handled. */
async function claimInboxItem(id: string, status: "APPROVED" | "DISCARDED"): Promise<void> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("transaction_inbox")
    .update(status === "APPROVED" ? { status, posted_at: now } : { status, discarded_at: now })
    .eq("id", id)
    .eq("status", "PENDING")
    .select("id");
  if (error) fail(error);
  if (!data || data.length === 0) throw new Error("inbox.errors.notPending");
}

export async function approveInboxItem(
  item: InboxItem,
  walletId: string,
  category: string,
  type: TransactionType = "EXPENSE"
): Promise<void> {
  // Claim first so a double click / second tab can never post the same item twice.
  await claimInboxItem(item.id, "APPROVED");
  try {
    await createTransaction({
      type,
      amount: item.amount,
      category,
      description: item.description,
      wallet_id: walletId,
      date: item.date,
    });
  } catch (err) {
    await supabase
      .from("transaction_inbox")
      .update({ status: "PENDING", posted_at: null })
      .eq("id", item.id);
    throw err;
  }
}

export async function discardInboxItem(id: string): Promise<void> {
  await claimInboxItem(id, "DISCARDED");
}

/** Drafts per call to the `inbox-approve` function (its MAX_IDS). */
const APPROVE_BATCH = 200;

/**
 * Approves many drafts on the server (`supabase/functions/inbox-approve`), a few requests per batch
 * instead of several per draft. Drafts without a wallet go to `fallbackWalletId`.
 * Returns how many were approved; drafts already handled elsewhere are skipped, not an error.
 */
export async function approveInboxItems(ids: string[], fallbackWalletId: string | null): Promise<number> {
  let approved = 0;
  for (let i = 0; i < ids.length; i += APPROVE_BATCH) {
    const { data, error } = await supabase.functions.invoke("inbox-approve", {
      body: { ids: ids.slice(i, i + APPROVE_BATCH), fallbackWalletId },
    });
    if (error) {
      // A function that is not deployed yet answers 404.
      const status = (error as { context?: Response }).context?.status;
      throw new Error(status === 404 ? "inbox.errors.notDeployed" : "inbox.errors.bulkFailed");
    }
    approved += Number(data?.approved) || 0;
  }
  return approved;
}

/** Discards many drafts in one update; ones already handled are left alone. */
export async function discardInboxItems(ids: string[]): Promise<void> {
  const { error } = await supabase
    .from("transaction_inbox")
    .update({ status: "DISCARDED", discarded_at: new Date().toISOString() })
    .in("id", ids)
    .eq("status", "PENDING");
  if (error) fail(error);
}
