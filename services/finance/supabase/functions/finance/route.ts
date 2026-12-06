// What every route module (ledger.ts, documents.ts, tax.ts) builds on: the Route type, response
// helpers and input validators. Free of Deno APIs so it can be tested anywhere.
import type { Db } from "./db.ts";

export interface Deps {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
}

/** The caller's access to the tenant, as answered by the tenant service. */
export interface Access {
  tenant_id: string;
  user_id: string;
  email: string;
  role: { id: string; name: string; is_system: boolean };
  permissions: string[];
}

export interface Ctx {
  request: Request;
  tenantId: string;
  /** Values of the `:name` segments of the route pattern. */
  params: Record<string, string>;
  query: Record<string, string>;
  /** Parsed JSON body of POST/PATCH; `{}` when there is none. */
  body: any;
  user: Access;
  /** PostgREST/RPC helper scoped to `tenantId` (see db.ts). */
  db: Db;
}

export interface Route {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  /** Relative to `/tenants/:tenantId`, e.g. `/journals/:id`. */
  pattern: string;
  /** A permission key from CONTRACT.md. The handler refuses the call without it. */
  permission: string;
  /** Return a Response, or any JSON-able value (sent as 200). Throw `HttpError` to refuse. */
  run(ctx: Ctx): Promise<Response | unknown>;
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};

export const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export const fail = (status: number, error: string) => reply(status, { error });

export const preflight = () => new Response(null, { status: 204, headers: CORS });

/** A text/csv download. */
export const csv = (text: string, filename: string) =>
  new Response(text, {
    status: 200,
    headers: { ...CORS, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });

/** Throw from a route to answer `{ error: code }` with that status. */
export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export const bad = (code = "invalid_input") => new HttpError(400, code);

// ---------------------------------------------------------------- validators (throw 400)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export const uuid = (v: unknown, code = "invalid_input"): string => {
  if (!isUuid(v)) throw bad(code);
  return v.toLowerCase();
};

export const date = (v: unknown): string => {
  if (!isDate(v)) throw bad("invalid_date");
  return v;
};

/** A trimmed non-empty string of at most `max` characters. */
export const text = (v: unknown, max = 200): string => {
  if (typeof v !== "string" || !v.trim() || v.trim().length > max) throw bad();
  return v.trim();
};

/** A trimmed string, or null when absent/empty. */
export const optText = (v: unknown, max = 500): string | null => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || v.trim().length > max) throw bad();
  return v.trim() || null;
};

export const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T => {
  if (!allowed.includes(v as T)) throw bad();
  return v as T;
};

/** A finite number >= 0 with at most 2 decimals (rupiah and sen), within numeric(18,2). */
export const money = (v: unknown): number => {
  // 9999999999999999.99 is not representable as a double (it rounds to 1e16), which numeric(18,2) refuses
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v >= 1e16 || Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) {
    throw bad("invalid_amount");
  }
  return Math.round(v * 100) / 100;
};

/** `?page=1&page_size=50` (max 200) as a limit and offset. */
export function pageParams(query: Record<string, string>) {
  const page = Math.max(1, Math.floor(Number(query.page ?? 1)) || 1);
  const size = Math.min(200, Math.max(1, Math.floor(Number(query.page_size ?? 50)) || 50));
  return { limit: size, offset: (page - 1) * size };
}

/** Today's date (UTC) as YYYY-MM-DD. */
export const today = () => new Date().toISOString().slice(0, 10);
