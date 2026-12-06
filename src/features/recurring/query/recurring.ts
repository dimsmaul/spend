import { supabase } from "@/lib/supabase";
import type { TransactionType } from "@/types";
import type { RecurringRule } from "../types";
import { fail } from "@/lib/api/atomic";
import { createTransaction } from "@/features/transactions/query/transactions";

const RULE_SELECT = "*, wallets!recurring_rules_wallet_id_fkey(name)";

function mapRule(r: any): RecurringRule {
  return {
    id: r.id,
    name: r.name,
    amount: Number(r.amount),
    type: r.type as TransactionType,
    interval: r.interval as "MONTHLY" | "WEEKLY" | "YEARLY",
    next_due_date: r.next_due_date,
    category: r.category,
    is_paused: !!r.is_paused,
    wallet_id: r.wallet_id,
    wallet_name: r.wallets?.name || null,
    to_wallet_id: r.to_wallet_id || null,
    admin_fee: Number(r.admin_fee) || 0,
    created_at: r.created_at,
  };
}

/**
 * Columns only a TRANSFER rule has. Sent only for transfers so expense/income rules never depend on the
 * recurring_rules.to_wallet_id / admin_fee columns (supabase/recurring-transfers.sql).
 */
function transferColumns(rule: { type?: TransactionType; wallet_id?: string; to_wallet_id?: string | null; admin_fee?: number }) {
  if (rule.type !== "TRANSFER") return {};
  if (!rule.to_wallet_id) throw new Error("recurring.errors.toWalletRequired");
  if (rule.to_wallet_id === rule.wallet_id) throw new Error("recurring.errors.sameWallet");
  return { to_wallet_id: rule.to_wallet_id, admin_fee: Math.max(0, Number(rule.admin_fee) || 0) };
}

/** category_id column value for a category name; {} when the name is not in `categories` (column stays untouched). */
async function categoryLink(name: string): Promise<{ category_id?: string }> {
  const { data, error } = await supabase.from("categories").select("id").eq("name", name).maybeSingle();
  if (error) fail(error);
  return data ? { category_id: data.id } : {};
}

export async function fetchRecurringRules(): Promise<RecurringRule[]> {
  const { data, error } = await supabase
    .from("recurring_rules")
    .select(RULE_SELECT)
    .order("next_due_date", { ascending: true });

  if (error) fail(error);
  return (data || []).map(mapRule);
}

export async function createRecurringRule(rule: {
  name: string;
  amount: number;
  type?: TransactionType;
  interval?: "MONTHLY" | "WEEKLY" | "YEARLY";
  next_due_date: string;
  category: string;
  wallet_id?: string;
  to_wallet_id?: string | null;
  admin_fee?: number;
}): Promise<RecurringRule> {
  if (!(rule.amount > 0)) throw new Error("recurring.errors.invalidAmount");
  if (!rule.wallet_id) throw new Error("recurring.errors.walletRequired");
  const transfer = transferColumns(rule);

  const { data, error } = await supabase
    .from("recurring_rules")
    .insert({
      name: rule.name,
      amount: rule.amount,
      type: rule.type || "EXPENSE",
      interval: rule.interval || "MONTHLY",
      next_due_date: rule.next_due_date,
      category: rule.category || "Tagihan",
      ...(await categoryLink(rule.category || "Tagihan")),
      wallet_id: rule.wallet_id || null,
      ...transfer,
      is_paused: false,
    })
    .select(RULE_SELECT)
    .single();

  if (error) fail(error);
  return mapRule(data);
}

export async function togglePauseRecurringRule(id: string, is_paused: boolean): Promise<void> {
  const { data, error } = await supabase
    .from("recurring_rules")
    .update({ is_paused, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");

  if (error) fail(error);
  // PostgREST returns no error when 0 rows match; treat that as a failure so the UI can show it.
  if (!data || data.length === 0) throw new Error("recurring.errors.notFound");
}

export async function deleteRecurringRule(id: string): Promise<void> {
  const { error } = await supabase.from("recurring_rules").delete().eq("id", id);
  if (error) fail(error);
}

export async function updateRecurringRule(
  id: string,
  rule: {
    name: string;
    amount: number;
    type: TransactionType;
    interval: "MONTHLY" | "WEEKLY" | "YEARLY";
    next_due_date: string;
    category: string;
    wallet_id: string;
    to_wallet_id?: string | null;
    admin_fee?: number;
  }
): Promise<RecurringRule> {
  if (!(rule.amount > 0)) throw new Error("recurring.errors.invalidAmount");
  if (!rule.wallet_id) throw new Error("recurring.errors.walletRequired");
  const transfer = transferColumns(rule);

  const { data, error } = await supabase
    .from("recurring_rules")
    .update({
      name: rule.name,
      amount: rule.amount,
      type: rule.type,
      interval: rule.interval,
      next_due_date: rule.next_due_date,
      category: rule.category || "Tagihan",
      ...(await categoryLink(rule.category || "Tagihan")),
      wallet_id: rule.wallet_id,
      ...transfer,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(RULE_SELECT)
    .maybeSingle();

  if (error) fail(error);
  if (!data) throw new Error("recurring.errors.notFound");
  return mapRule(data);
}

// ============================================================================
// Automatic execution (client-side runner; no pg_cron / edge function available)
// ============================================================================

type Interval = RecurringRule["interval"];

/** Local calendar date as YYYY-MM-DD (not UTC, so "today" is right around midnight in any timezone). */
export function todayLocal(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/**
 * The k-th occurrence after `start`. Always derived from `start` (not from the previous
 * occurrence) so a 31st clamped to the 28th does not drift: 31 Jan -> 28 Feb -> 31 Mar.
 * WEEKLY +7d, MONTHLY +1 month (day clamped to month end), YEARLY +1 year (29 Feb clamps to 28 Feb).
 */
export function occurrenceAt(start: string, interval: Interval, k: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const out = (yy: number, mm0: number, dd: number) =>
    `${String(yy).padStart(4, "0")}-${String(mm0 + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;

  if (interval === "WEEKLY") {
    const t = new Date(Date.UTC(y, m - 1, d + 7 * k));
    return out(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  }
  const totalMonths = interval === "YEARLY" ? (m - 1) + 12 * k : (m - 1) + k;
  const yy = y + Math.floor(totalMonths / 12);
  const mm0 = ((totalMonths % 12) + 12) % 12;
  return out(yy, mm0, Math.min(d, daysInMonth(yy, mm0)));
}

export interface RecurringRunResult {
  created: number;
  /** Rules that could not run because their wallet is missing, deleted or archived. */
  skipped: Array<{ id: string; name: string; reason: "walletMissing" }>;
  errors: Array<{ id: string; name: string; message: string }>;
}

const MAX_CATCHUP = 366;

/**
 * Create a real transaction for every occurrence of every active rule that is due on or before
 * `today`, then advance next_due_date past `today` (missed periods are caught up, oldest first).
 *
 * Idempotent across tabs / double mounts: each occurrence is claimed first with a compare-and-swap
 * UPDATE (next_due_date = old), and the transaction is only created when exactly that UPDATE matched.
 * If creating the transaction fails the claim is rolled back (best effort) and the error is reported.
 */
export async function runDueRecurringRules(today: string = todayLocal()): Promise<RecurringRunResult> {
  const result: RecurringRunResult = { created: 0, skipped: [], errors: [] };

  const { data: rules, error } = await supabase
    .from("recurring_rules")
    .select("*")
    .eq("is_paused", false)
    .lte("next_due_date", today)
    .order("next_due_date", { ascending: true });
  if (error) fail(error);
  if (!rules || rules.length === 0) return result;

  const { data: wallets, error: wErr } = await supabase.from("wallets").select("id").eq("is_archived", false);
  if (wErr) fail(wErr);
  const activeWalletIds = new Set((wallets || []).map((w: any) => w.id));

  for (const rule of rules) {
    const isTransfer = rule.type === "TRANSFER";
    if (!rule.wallet_id || !activeWalletIds.has(rule.wallet_id) || (isTransfer && !activeWalletIds.has(rule.to_wallet_id))) {
      result.skipped.push({ id: rule.id, name: rule.name, reason: "walletMissing" });
      continue;
    }

    const start: string = rule.next_due_date;
    const interval = rule.interval as Interval;
    let k = 0;
    let occurrence = start;
    while (occurrence <= today && k < MAX_CATCHUP) {
      const next = occurrenceAt(start, interval, k + 1);

      // 1. Claim this occurrence. Zero rows matched = another tab/run (or a pause) got there first.
      const { data: claimed, error: claimErr } = await supabase
        .from("recurring_rules")
        .update({ next_due_date: next, updated_at: new Date().toISOString() })
        .eq("id", rule.id)
        .eq("next_due_date", occurrence)
        .eq("is_paused", false)
        .select("id");
      if (claimErr) {
        result.errors.push({ id: rule.id, name: rule.name, message: claimErr.message });
        break;
      }
      if (!Array.isArray(claimed) || claimed.length !== 1) break;

      // 2. Post the transaction (wallet balance, budget and goal rules all live in createTransaction).
      try {
        await createTransaction({
          type: rule.type as TransactionType,
          amount: Number(rule.amount),
          category: rule.category,
          description: rule.name,
          wallet_id: rule.wallet_id,
          ...(isTransfer ? { to_wallet_id: rule.to_wallet_id, admin_fee: Number(rule.admin_fee) || 0 } : {}),
          date: occurrence,
          notes: `recurring:${rule.id}`,
        });
        result.created += 1;
      } catch (err: any) {
        // 3. Roll the claim back so the occurrence is retried next time.
        await supabase
          .from("recurring_rules")
          .update({ next_due_date: occurrence })
          .eq("id", rule.id)
          .eq("next_due_date", next);
        result.errors.push({ id: rule.id, name: rule.name, message: err?.message || "errors.unknown" });
        break;
      }

      k += 1;
      occurrence = next;
    }
  }

  return result;
}
