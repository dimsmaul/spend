// Approves many Inbox drafts in one call, all or nothing. The writes happen in the Postgres
// function `approve_inbox_items` (supabase/inbox-approve.sql), one database transaction for the
// whole batch. This function only works out each draft's budget month with the cut-off setting,
// which lives in TypeScript (`_shared/cutoff-math.ts`) and is shared with the app.
// Runs as the caller (their token, not the service key), so it can do nothing the app cannot.
// Kept free of Deno APIs so it can be tested anywhere.
import { DEFAULT_CUTOFF, CUTOFF_KEY, periodOf, toCutoff } from "../_shared/cutoff-math.ts";
import { fail, preflight, reply, signedInUser, type Deps } from "../_shared/gate.ts";

/** Ids travel in the URL of the drafts lookup; this keeps it well under PostgREST's limit. */
export const MAX_IDS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    async function rest(path: string, payload?: unknown): Promise<any> {
      const response = await deps.fetch(`${url}/rest/v1/${path}`, {
        method: payload === undefined ? "GET" : "POST",
        headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`${path.split("?")[0]} -> ${response.status}`);
      return response.json();
    }

    try {
      const list = encodeURIComponent(`in.(${(ids as string[]).join(",")})`);
      const drafts: { id: string; date: string }[] = await rest(
        `transaction_inbox?id=${list}&status=eq.PENDING&select=id,date`,
      );
      if (!drafts.length) return reply(200, { approved: 0 });

      const cutoff = await rest(`app_settings?key=eq.${CUTOFF_KEY}&select=value`)
        .then(([row]: any[]) => toCutoff(row?.value))
        .catch(() => DEFAULT_CUTOFF);
      const periods = Object.fromEntries(drafts.map((d) => [d.id, periodOf(d.date, cutoff)]));

      const approved = await rest("rpc/approve_inbox_items", {
        p_ids: drafts.map((d) => d.id),
        p_fallback_wallet: fallbackWallet,
        p_periods: periods,
      });
      return reply(200, { approved: Number(approved) || 0 });
    } catch (error) {
      // Status codes only: no financial data in the log.
      console.error(error instanceof Error ? error.message : "approve failed");
      return fail(500, "failed");
    }
  };
}
