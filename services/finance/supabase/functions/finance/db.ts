// A tiny PostgREST / RPC client over an injected fetch, using the service key.
// When made with a tenant id, every select/update/remove is filtered by `tenant_id` and every
// insert/upsert gets it filled in, so a route cannot touch another tenant's rows by accident.
// `rpc` is not scoped: pass the tenant as the SQL function's argument.

export type Prim = string | number | boolean | null;
export type Op = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "like" | "ilike";
/** [column, operator, value]; for `in` the value is an array. */
export type Filter = [string, Op, Prim | Prim[]];

export interface Query {
  /** Equality filters: `{ id: "…", status: "DRAFT" }`. */
  where?: Record<string, Prim>;
  /** Other filters, e.g. `[["date", "gte", "2026-01-01"], ["date", "lte", "2026-01-31"]]`. */
  filter?: Filter[];
  /** PostgREST select list, e.g. `*,account:accounts(id,code,name)`. Default `*`. */
  columns?: string;
  /** e.g. `date.desc,created_at.desc`. */
  order?: string;
  limit?: number;
  offset?: number;
}

/** A refusal from Postgres. `message` is the SQL `raise exception` text; `pg` the SQLSTATE. */
export class DbError extends Error {
  constructor(public status: number, public pg: string, message: string) {
    super(message);
  }
}

export interface Db {
  select<T = any>(table: string, query?: Query): Promise<T[]>;
  one<T = any>(table: string, query?: Query): Promise<T | null>;
  /** One page plus the total number of matching rows. */
  page<T = any>(table: string, query?: Query): Promise<{ items: T[]; total: number }>;
  insert<T = any>(table: string, rows: object | object[]): Promise<T[]>;
  /** Insert, or merge into the row with the same primary key. */
  upsert<T = any>(table: string, row: object): Promise<T[]>;
  update<T = any>(table: string, query: Pick<Query, "where" | "filter">, patch: object): Promise<T[]>;
  remove<T = any>(table: string, query: Pick<Query, "where" | "filter">): Promise<T[]>;
  rpc<T = any>(fn: string, args?: object): Promise<T>;
}

export interface DbConfig {
  url: string;
  key: string;
  fetch: typeof fetch;
}

const enc = (v: Prim | Prim[]) => (Array.isArray(v) ? `(${v.map((x) => String(x)).join(",")})` : v === null ? "null" : String(v));

export function createDb({ url, key, fetch }: DbConfig, tenantId?: string): Db {
  const headers = (extra: Record<string, string> = {}) => ({
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  });

  function filters(q: Query | undefined, params: URLSearchParams) {
    if (tenantId) params.append("tenant_id", `eq.${tenantId}`);
    for (const [col, v] of Object.entries(q?.where ?? {})) params.append(col, v === null ? "is.null" : `eq.${v}`);
    for (const [col, op, v] of q?.filter ?? []) params.append(col, `${op}.${enc(v)}`);
  }

  async function call(method: string, path: string, params: URLSearchParams, body?: unknown, extra?: Record<string, string>) {
    const query = params.toString();
    const response = await fetch(`${url}/rest/v1/${path}${query ? `?${query}` : ""}`, {
      method,
      headers: headers(extra),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const err: any = await response.json().catch(() => null);
      throw new DbError(response.status, String(err?.code ?? ""), String(err?.message ?? `db_${response.status}`));
    }
    return response;
  }

  const json = async (response: Response) => {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };

  function selectParams(q: Query = {}) {
    const params = new URLSearchParams({ select: q.columns ?? "*" });
    filters(q, params);
    if (q.order) params.set("order", q.order);
    if (q.limit !== undefined) params.set("limit", String(q.limit));
    if (q.offset) params.set("offset", String(q.offset));
    return params;
  }

  const withTenant = (row: object) => (tenantId ? { ...row, tenant_id: tenantId } : row);

  return {
    async select(table, q) {
      return (await json(await call("GET", table, selectParams(q)))) ?? [];
    },
    async one(table, q) {
      const rows = await json(await call("GET", table, selectParams({ ...q, limit: 1 })));
      return rows?.[0] ?? null;
    },
    async page(table, q) {
      const response = await call("GET", table, selectParams(q), undefined, { Prefer: "count=exact" });
      const items = (await json(response)) ?? [];
      // content-range: 0-49/123 (or */0)
      const total = Number(response.headers.get("content-range")?.split("/")[1]);
      return { items, total: Number.isFinite(total) ? total : items.length };
    },
    async insert(table, rows) {
      const body = Array.isArray(rows) ? rows.map(withTenant) : withTenant(rows);
      return (await json(await call("POST", table, new URLSearchParams(), body, { Prefer: "return=representation" }))) ?? [];
    },
    async upsert(table, row) {
      return (
        (await json(
          await call("POST", table, new URLSearchParams(), withTenant(row), {
            Prefer: "resolution=merge-duplicates,return=representation",
          }),
        )) ?? []
      );
    },
    async update(table, q, patch) {
      const params = new URLSearchParams();
      filters(q, params);
      return (await json(await call("PATCH", table, params, patch, { Prefer: "return=representation" }))) ?? [];
    },
    async remove(table, q) {
      const params = new URLSearchParams();
      filters(q, params);
      return (await json(await call("DELETE", table, params, undefined, { Prefer: "return=representation" }))) ?? [];
    },
    async rpc(fn, args = {}) {
      return json(await call("POST", `rpc/${fn}`, new URLSearchParams(), args));
    },
  };
}
