// Calls to the project's own database, storage and auth with the service key.
import type { Deps } from "../gate.ts";

export const BUCKET = "receipts";

export function service(deps: Deps) {
  const url = deps.env("SUPABASE_URL");
  const key = deps.env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("not_configured");
  const auth = { apikey: key, Authorization: `Bearer ${key}` };

  const request = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
    deps.fetch(`${url}${path}`, { ...init, headers: { ...auth, ...init.headers } });

  const json = (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) =>
    request(path, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  /** Like `json`, but anything other than success is an error. */
  async function must(path: string, method: string, body?: unknown, headers?: Record<string, string>) {
    const response = await json(path, method, body, headers);
    if (!response.ok) throw new Error(`${method} ${path.split("?")[0]} -> ${response.status}`);
    return response;
  }

  return { url, request, json, must };
}

/** A value inside a PostgREST filter. */
export const eq = (value: string) => `eq.${encodeURIComponent(value)}`;

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
