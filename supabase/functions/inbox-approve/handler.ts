// Approves many Inbox drafts in one call: a handful of database requests for the whole batch
// instead of several per draft. Records what approving one draft in the app records: the
// transaction, the wallet balance and the spent amount of the budgets covering its category.
// Runs as the caller (their token, not the service key), so it can do nothing the app cannot.
// Kept free of Deno APIs so it can be tested anywhere.
import { DEFAULT_CUTOFF, CUTOFF_KEY, periodOf, toCutoff } from "../_shared/cutoff-math.ts";
import { fail, preflight, reply, signedInUser, type Deps } from "../_shared/gate.ts";

/** Ids travel in the URL of each request; this keeps it well under PostgREST's limit. */
export const MAX_IDS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Compare-and-set attempts per row, as in the app (`src/lib/api/atomic.ts`). */
const RETRIES = 30;

interface Draft {
  id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  wallet_id: string | null;
  raw_data: { type?: string } | null;
}

/** A PostgREST `in.(...)` filter, URL-encoded; values are quoted, so commas and spaces in names are safe. */
const inList = (values: string[]) =>
  encodeURIComponent(`in.(${values.map((v) => `"${v.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`).join(",")})`);
const q = encodeURIComponent;

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();
    if (request.method !== "POST") return fail(405, "method_not_allowed");
    if (!(await signedInUser(request, deps))) return fail(401, "not_signed_in");

    const body: any = await request.json().catch(() => null);
    const ids: unknown = body?.ids;
    const fallbackWallet: unknown = body?.fallbackWalletId ?? null;
    if (
      !Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS ||
      !ids.every((id) => typeof id === "string" && UUID.test(id)) ||
      (fallbackWallet !== null && (typeof fallbackWallet !== "string" || !UUID.test(fallbackWallet)))
    ) {
      return fail(400, "invalid_input");
    }

    const url = deps.env("SUPABASE_URL");
    const apikey = request.headers.get("apikey") ?? deps.env("SUPABASE_ANON_KEY");
    if (!url || !apikey) return fail(500, "not_configured");
    const headers = { apikey, Authorization: request.headers.get("authorization")!, "Content-Type": "application/json" };

    async function rest(path: string, method = "GET", payload?: unknown, prefer?: string): Promise<any> {
      const response = await deps.fetch(`${url}/rest/v1/${path}`, {
        method,
        headers: prefer ? { ...headers, Prefer: prefer } : headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`${method} ${path.split("?")[0]} -> ${response.status}`);
      return response.status === 204 ? null : response.json().catch(() => null);
    }

    /** Adds `delta` to one number without losing a concurrent write (compare-and-set, retried). */
    async function adjust(table: string, id: string, column: string, delta: number, min?: number) {
      for (let attempt = 0; attempt < RETRIES; attempt++) {
        const [row] = await rest(`${table}?id=eq.${id}&select=${column}`);
        if (!row) throw new Error(`${table} ${id} missing`);
        const current = Number(row[column]);
        const next = min === undefined ? current + delta : Math.max(min, current + delta);
        const updated = await rest(
          `${table}?id=eq.${id}&${column}=eq.${q(String(row[column]))}`,
          "PATCH",
          { [column]: next, updated_at: new Date().toISOString() },
          "return=representation",
        );
        if (updated?.length) return;
      }
      throw new Error(`${table} ${id} busy`);
    }

    // Claim first: only drafts still PENDING come back, so a second tab or a double click
    // never records the same draft twice.
    let claimed: Draft[];
    try {
      claimed = await rest(
        `transaction_inbox?id=${inList(ids as string[])}&status=eq.PENDING&select=id,amount,category,description,date,wallet_id,raw_data`,
        "PATCH",
        { status: "APPROVED", posted_at: new Date().toISOString() },
        "return=representation",
      );
    } catch (error) {
      console.error(error instanceof Error ? error.message : "claim failed");
      return fail(500, "failed");
    }
    if (!claimed.length) return reply(200, { approved: 0 });

    // ponytail: REST calls are not one database transaction, so a failure is undone step by step
    // below. A Postgres function would make the batch truly atomic if that ever matters.
    const undo: Array<() => Promise<unknown>> = [];
    try {
      const txs = claimed.map((draft) => ({
        type: draft.raw_data?.type === "INCOME" ? "INCOME" : "EXPENSE",
        amount: Number(draft.amount),
        category: draft.category || "Lainnya",
        description: draft.description,
        wallet_id: draft.wallet_id ?? fallbackWallet,
        date: draft.date,
      }));
      const inserted: { id: string }[] = await rest("transactions?select=id", "POST", txs, "return=representation");
      undo.push(() => rest(`transactions?id=${inList(inserted.map((t) => t.id))}`, "DELETE"));

      // One balance change per wallet, the net of the whole batch.
      const wallets = new Map<string, number>();
      for (const tx of txs) {
        if (tx.wallet_id) wallets.set(tx.wallet_id, (wallets.get(tx.wallet_id) ?? 0) + (tx.type === "INCOME" ? tx.amount : -tx.amount));
      }
      for (const [id, delta] of wallets) {
        if (!delta) continue;
        await adjust("wallets", id, "balance", delta);
        undo.push(() => adjust("wallets", id, "balance", -delta));
      }

      // Budgets: every budget of an expense's period that covers its category, as in the app.
      const expenses = txs.filter((tx) => tx.type === "EXPENSE" && tx.amount);
      const names = [...new Set(expenses.map((tx) => tx.category))];
      if (names.length) {
        const cutoff = await rest(`app_settings?key=eq.${CUTOFF_KEY}&select=value`)
          .then(([row]: any[]) => toCutoff(row?.value))
          .catch(() => DEFAULT_CUTOFF);
        const categories: { id: string; name: string }[] = await rest(`categories?name=${inList(names)}&select=id,name`);
        const links: { budget_id: string; category_id: string }[] = categories.length
          ? await rest(`budget_categories?category_id=${inList(categories.map((c) => c.id))}&select=budget_id,category_id`)
          : [];
        const budgets: { id: string; period: string }[] = links.length
          ? await rest(`budgets?id=${inList([...new Set(links.map((l) => l.budget_id))])}&select=id,period`)
          : [];
        for (const budget of budgets) {
          const covered = new Set(
            links.filter((l) => l.budget_id === budget.id)
              .map((l) => categories.find((c) => c.id === l.category_id)?.name),
          );
          const delta = expenses
            .filter((tx) => covered.has(tx.category) && periodOf(tx.date, cutoff) === budget.period)
            .reduce((sum, tx) => sum + tx.amount, 0);
          if (!delta) continue;
          await adjust("budgets", budget.id, "spent_amount", delta, 0);
          undo.push(() => adjust("budgets", budget.id, "spent_amount", -delta, 0));
        }
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : "approve failed");
      for (const step of undo.reverse()) await step().catch(() => {});
      await rest(
        `transaction_inbox?id=${inList(claimed.map((d) => d.id))}`,
        "PATCH",
        { status: "PENDING", posted_at: null },
      ).catch(() => {});
      return fail(500, "failed");
    }

    return reply(200, { approved: claimed.length });
  };
}
