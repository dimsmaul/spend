// Daily exchange rates: Bank Indonesia's rates, read through Frankfurter (free, no key), saved in
// exchange_rates as base-currency units per one unit of each currency. Called once a day by the
// database's scheduled job (supabase/fx-rates-cron.sql). Deployed WITHOUT JWT verification: the
// caller proves itself with the bot's admin password, as the receipt cleanup does.
// Kept free of Deno APIs so it can be tested anywhere.
import { eq, service } from "../_shared/bot/db.ts";
import { readConfig } from "../_shared/bot/config.ts";
import { fail, reply, type Deps } from "../_shared/gate.ts";
import { same } from "../bot-webhook/verify.ts";

export const API = "https://api.frankfurter.dev/v2";
/** Frankfurter's Bank Indonesia history starts here. */
export const FIRST_DAY = "2024-01-02";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface Rate {
  base: string;
  currency: string;
  date: string;
  rate: number;
  source: string;
}

/** Rows of one currency quoted in the base, as Frankfurter sends them; anything malformed is dropped. */
export function parseRates(body: unknown, currency: string, base: string): Rate[] {
  if (!Array.isArray(body)) return [];
  return body
    .filter(
      (row) =>
        row?.base === currency &&
        row?.quote === base &&
        typeof row?.date === "string" &&
        DAY.test(row.date) &&
        typeof row?.rate === "number" &&
        Number.isFinite(row.rate) &&
        row.rate > 0,
    )
    .map((row) => ({ base, currency, date: row.date, rate: row.rate, source: "BI" }));
}

/** ISO codes Bank Indonesia publishes, from Frankfurter's list. */
export function parseCurrencies(body: unknown): string[] {
  if (!Array.isArray(body)) return [];
  return body
    .map((row) => row?.iso_code)
    .filter((code): code is string => typeof code === "string" && /^[A-Z]{3}$/.test(code));
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Brings every currency up to today. A currency with nothing saved yet gets its whole history
 * from FIRST_DAY; otherwise it starts again from its last saved day (saving it again is harmless).
 */
export async function refreshRates(deps: Deps, until = today()) {
  const db = service(deps);
  const settings = await (await db.must(`/rest/v1/app_settings?select=value&key=${eq("currency")}`, "GET")).json();
  const base: string = settings?.[0]?.value?.base || "IDR";

  const listed = await deps.fetch(`${API}/currencies?providers=BI`);
  if (!listed.ok) throw new Error(`currencies -> ${listed.status}`);
  const currencies = parseCurrencies(await listed.json()).filter((code) => code !== base);

  let saved = 0;
  const failed: string[] = [];
  // ponytail: one currency at a time (about 26 small requests); fine for a daily job
  for (const currency of currencies) {
    try {
      const last = await (
        await db.must(
          `/rest/v1/exchange_rates?select=date&base=${eq(base)}&currency=${eq(currency)}&order=date.desc&limit=1`,
          "GET",
        )
      ).json();
      const from = last?.[0]?.date ?? FIRST_DAY;
      const query = new URLSearchParams({ base: currency, quotes: base, providers: "BI", from, to: until });
      const response = await deps.fetch(`${API}/rates?${query}`);
      if (!response.ok) throw new Error(`rates -> ${response.status}`);
      const rows = parseRates(await response.json(), currency, base);
      if (rows.length > 0) {
        await db.must("/rest/v1/exchange_rates?on_conflict=base,currency,date", "POST", rows, {
          Prefer: "resolution=merge-duplicates,return=minimal",
        });
      }
      saved += rows.length;
    } catch (error) {
      console.error("fx-rates", currency, error instanceof Error ? error.message : "error");
      failed.push(currency);
    }
  }
  return { base, currencies: currencies.length, saved, failed };
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== "POST") return fail(404, "not_found");
    try {
      const given = request.headers.get("x-admin-secret");
      const admin = given ? await readConfig<{ secret: string }>(deps, "admin") : null;
      if (!same(given, admin?.secret)) return fail(401, "bad_signature");
      const result = await refreshRates(deps);
      return reply(result.failed.length === result.currencies && result.currencies > 0 ? 502 : 200, result);
    } catch (error) {
      console.error("fx-rates", error instanceof Error ? error.message : "error");
      return fail(500, "failed");
    }
  };
}
