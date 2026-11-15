import { supabase } from "@/lib/supabase";
import { createTransaction } from "@/features/transactions/query/transactions";
import { fail } from "@/lib/api/atomic";
import type { TransactionType } from "@/types";
import type { InboxItem } from "../types";

const INBOX_SELECT = "*, wallets!transaction_inbox_wallet_id_fkey(name)";

function mapInboxItem(item: any): InboxItem {
  return {
    id: item.id,
    source: item.source,
    description: item.description,
    amount: Number(item.amount),
    date: item.date,
    category: item.category,
    wallet_id: item.wallet_id,
    wallet_name: item.wallets?.name || "",
    status: item.status,
    confidence_score: item.confidence_score ? Number(item.confidence_score) : undefined,
    created_at: item.created_at,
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
  source: "RECEIPT" | "BANK_CSV" | "RECURRING" | "MANUAL";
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
