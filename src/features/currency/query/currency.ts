import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";

/** app_settings key of the base currency: {"base": "IDR"}. The database reads it too (base_currency()). */
export const CURRENCY_KEY = "currency";
export const DEFAULT_BASE = "IDR";

export async function fetchBaseCurrency(): Promise<string> {
  const { data, error } = await supabase.from("app_settings").select("value").eq("key", CURRENCY_KEY).maybeSingle();
  if (error) fail(error);
  const base = data?.value?.base;
  return typeof base === "string" && /^[A-Z]{3}$/.test(base) ? base : DEFAULT_BASE;
}

/**
 * Changes the app-wide base currency. Only allowed while nothing is recorded: every saved base
 * amount and every rate is in the base currency. Wallets still in the old base move with it.
 */
export async function saveBaseCurrency(base: string): Promise<string> {
  const { data: any, error: anyErr } = await supabase.from("transactions").select("id").limit(1);
  if (anyErr) fail(anyErr);
  if (any && any.length > 0) throw new Error("profile.errors.baseLocked");

  const old = await fetchBaseCurrency();
  const { data: existing, error: readErr } = await supabase.from("app_settings").select("key").eq("key", CURRENCY_KEY).maybeSingle();
  if (readErr) fail(readErr);
  const row = { value: { base }, updated_at: new Date().toISOString() };
  const { error } = existing
    ? await supabase.from("app_settings").update(row).eq("key", CURRENCY_KEY)
    : await supabase.from("app_settings").insert({ key: CURRENCY_KEY, ...row });
  if (error) fail(error);
  const { error: wErr } = await supabase.from("wallets").update({ currency: base }).eq("currency", old);
  if (wErr) fail(wErr);
  return base;
}

/** Today's rate of every currency that has one: base-currency units per one unit. */
export async function fetchLatestRates(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from("latest_exchange_rates").select("currency, rate");
  // ponytail: no view before multi-currency.sql is applied; then only the base currency exists
  if (error) return {};
  return Object.fromEntries((data || []).map((r: any) => [r.currency, Number(r.rate)]));
}
