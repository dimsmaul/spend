import { supabase } from "@/lib/supabase";

// The tenant and finance services are separate Supabase projects (see services/CONTRACT.md).
// Empty URL = feature off. The values are live bindings so tests can switch them with
// configureServices().
const clean = (url: string | undefined) => (url ?? "").trim().replace(/\/+$/, "");

export let tenantUrl = clean(import.meta.env.VITE_TENANT_SUPABASE_URL);
export let financeUrl = clean(import.meta.env.VITE_FINANCE_SUPABASE_URL);
export let tenantEnabled = !!tenantUrl;
export let financeEnabled = tenantEnabled && !!financeUrl;

/** Override the service URLs (tests). Pass "" to switch a service off. */
export function configureServices(urls: { tenant?: string; finance?: string }) {
  if (urls.tenant !== undefined) tenantUrl = clean(urls.tenant);
  if (urls.finance !== undefined) financeUrl = clean(urls.finance);
  tenantEnabled = !!tenantUrl;
  financeEnabled = tenantEnabled && !!financeUrl;
}

export type ServiceInit = Omit<RequestInit, "body"> & { body?: unknown };

/**
 * Calls `${base}/functions/v1/${fn}${path}` with the current Supabase session token.
 * Returns parsed JSON (text for `text/csv`); throws `Error(<error code>)` on a non-2xx answer.
 */
export async function serviceFetch<T = unknown>(
  base: string,
  fn: string,
  path: string,
  init: ServiceInit = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  const token = data?.session?.access_token;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let body: BodyInit | undefined;
  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
  }
  const res = await fetch(`${base}/functions/v1/${fn}${path}`, { ...init, headers, body });
  if (res.ok && (res.headers.get("content-type") ?? "").includes("text/csv")) {
    return (await res.text()) as T;
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new Error(payload?.error || `http_${res.status}`);
  return payload as T;
}
