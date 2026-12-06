// Finance service entry: CORS, access check against the tenant service, routing, error mapping.
// The routes live in ledger.ts, documents.ts and tax.ts (each exports `routes: Route[]`).
// Kept free of Deno APIs so it can be tested anywhere.
import { createDb, DbError } from "./db.ts";
import { routes as documents } from "./documents.ts";
import { routes as ledger } from "./ledger.ts";
import { fail, HttpError, preflight, reply, isUuid, type Access, type Deps, type Route } from "./route.ts";
import { routes as tax } from "./tax.ts";

export type { Deps } from "./route.ts";

const ROUTES: Route[] = [...ledger, ...documents, ...tax];

/**
 * Status for a `raise exception '<code>'` coming out of SQL. Unlisted snake_case messages are
 * passed on as 409, so a new SQL function only needs an entry here when it should be a 400/404.
 */
export const SQL_ERRORS: Record<string, number> = {
  journal_unbalanced: 400,
  journal_too_few_lines: 400,
  account_inactive: 400,
  account_not_found: 400,
  not_found: 404,
  not_draft: 409,
  not_posted: 409,
  period_closed: 409,
  fiscal_year_overlap: 409,
  journal_immutable: 409,
  account_mapping_missing: 409,
  contact_not_found: 400,
  contact_kind_mismatch: 400,
  document_empty: 400,
  document_inconsistent: 400,
  invalid_amount: 400,
  wht_not_allowed: 400,
  invalid_cash_account: 400,
  wht_exceeds_document: 409,
  payment_voided: 409,
  invalid_input: 400,
  not_payable: 409,
  payment_exceeds_outstanding: 409,
  has_payments: 409,
};

/** Postgres refusals that are not our own codes (SQLSTATE). */
const PG_ERRORS: Record<string, [number, string]> = {
  "23505": [409, "duplicate"],
  "23503": [409, "in_use"],
  "23514": [400, "invalid_input"],
  "22P02": [400, "invalid_input"],
  "22003": [400, "invalid_amount"],
  "22007": [400, "invalid_date"],
  "22008": [400, "invalid_date"],
};

function mapError(error: unknown): Response {
  if (error instanceof HttpError) return fail(error.status, error.code);
  if (error instanceof DbError) {
    if (/^[a-z][a-z0-9_]*$/.test(error.message)) return fail(SQL_ERRORS[error.message] ?? 409, error.message);
    const known = PG_ERRORS[error.pg];
    if (known) return fail(known[0], known[1]);
    console.error(`db ${error.status} ${error.pg} ${error.message}`);
    return fail(500, "internal_error");
  }
  console.error(error);
  return fail(500, "internal_error");
}

const segments = (path: string) => path.split("/").filter(Boolean);

/** Params of the route when `path` fits its pattern, else null. */
function match(pattern: string, path: string): Record<string, string> | null {
  const want = segments(pattern);
  const have = segments(path);
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(":")) params[want[i].slice(1)] = decodeURIComponent(have[i]);
    else if (want[i] !== have[i]) return null;
  }
  return params;
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();

    const tenantService = deps.env("TENANT_SERVICE_URL")?.replace(/\/+$/, "");
    if (!tenantService) return fail(503, "finance_disabled");
    const dbUrl = deps.env("SUPABASE_URL");
    const dbKey = deps.env("SUPABASE_SERVICE_ROLE_KEY");
    if (!dbUrl || !dbKey) return fail(500, "not_configured");

    // `/functions/v1/finance/tenants/:tenantId/<rest>`; whatever comes before `/tenants/` is ignored.
    const url = new URL(request.url);
    const at = url.pathname.indexOf("/tenants/");
    if (at < 0) return fail(404, "not_found");
    const [tenantId, ...rest] = segments(url.pathname.slice(at + "/tenants/".length));
    if (!isUuid(tenantId)) return fail(404, "not_found");
    const path = `/${rest.join("/")}`;

    let route: Route | undefined;
    let params: Record<string, string> = {};
    let pathMatched = false;
    for (const candidate of ROUTES) {
      const found = match(candidate.pattern, path);
      if (!found) continue;
      pathMatched = true;
      if (candidate.method === request.method) {
        route = candidate;
        params = found;
        break;
      }
    }
    if (!route) return pathMatched ? fail(405, "method_not_allowed") : fail(404, "not_found");

    // Who is calling, and what may they do here: ask the tenant service with the caller's token.
    const authorization = request.headers.get("authorization");
    if (!authorization) return fail(401, "not_signed_in");
    let access: Access;
    try {
      const headers: Record<string, string> = { authorization };
      const apikey = request.headers.get("apikey");
      if (apikey) headers.apikey = apikey;
      const response = await deps.fetch(`${tenantService}/tenants/${tenantId.toLowerCase()}/access`, { headers });
      if (response.status === 401 || response.status === 403) {
        const body: any = await response.json().catch(() => null);
        return fail(response.status, typeof body?.error === "string" ? body.error : response.status === 401 ? "not_signed_in" : "forbidden");
      }
      if (!response.ok) return fail(502, "tenant_service_error");
      access = await response.json();
    } catch {
      return fail(502, "tenant_service_unreachable");
    }
    if (!Array.isArray(access?.permissions)) return fail(502, "tenant_service_error");
    if (!access.permissions.includes(route.permission)) return fail(403, "forbidden");

    try {
      let body: any = {};
      if (request.method === "POST" || request.method === "PATCH") {
        const raw = await request.text();
        if (raw.trim()) {
          try {
            body = JSON.parse(raw);
          } catch {
            return fail(400, "invalid_input");
          }
        }
        if (body === null || typeof body !== "object") return fail(400, "invalid_input");
      }
      const result = await route.run({
        request,
        tenantId: tenantId.toLowerCase(),
        params,
        query: Object.fromEntries(url.searchParams),
        body,
        user: access,
        db: createDb({ url: dbUrl, key: dbKey, fetch: deps.fetch }, tenantId.toLowerCase()),
      });
      return result instanceof Response ? result : reply(200, result);
    } catch (error) {
      return mapError(error);
    }
  };
}
