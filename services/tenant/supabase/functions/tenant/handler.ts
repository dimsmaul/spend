// Tenant service: companies, members, invitations, roles and the permission check the other
// services call (GET /tenants/:id/access). Contract: services/CONTRACT.md.
// The tables are only reachable with the service key, over PostgREST. Kept free of Deno APIs so it
// can be tested anywhere.
import { fail, preflight, reply, signedInUser, type Deps, type SignedInUser } from "../_shared/http.ts";
import { EMAIL, PERMISSIONS, permissionList, tenantFields, text, UUID } from "./permissions.ts";

interface Role {
  id: string;
  name: string;
  is_system: boolean;
}
interface Access {
  role: Role;
  permissions: string[];
}
interface Ctx {
  user: SignedInUser;
  db: Db;
  body: any;
  query: URLSearchParams;
  params: string[];
}
type Db = (path: string, init?: { method?: string; body?: unknown; one?: boolean }) => Promise<{ ok: boolean; status: number; data: any }>;
type Route = [method: string, pattern: RegExp, run: (ctx: Ctx) => Promise<Response>];

const ID = "([0-9a-fA-F-]{36})";
const ROLE_SELECT = "id,name,is_system,role_permissions(permission)";
const MEMBER_SELECT = "user_id,email,created_at,role:roles(id,name,is_system)";

const roleOf = ({ id, name, is_system }: Role): Role => ({ id, name, is_system });
const permissionsOf = (role: any): string[] => (role.role_permissions ?? []).map((p: any) => p.permission).sort();
const holds = (access: Access | null, key: string): access is Access => !!access?.permissions.includes(key);
const isOwner = (access: Access) => access.role.is_system;
/** True when `perms` go beyond what a non-Owner caller holds themselves. */
const exceeds = (access: Access, perms: string[]) => !isOwner(access) && perms.some((p) => !access.permissions.includes(p));
const q = encodeURIComponent;

/** Turns a refusal from the database into one of the app's codes. */
function dbFail(result: { status: number; data: any }, conflict = "conflict") {
  const message = String(result.data?.message ?? "");
  if (message === "last_owner") return fail(409, "last_owner");
  if (message === "email_mismatch") return fail(403, "email_mismatch");
  if (message === "not_pending") return fail(409, "not_pending");
  if (message === "not_found") return fail(404, "not_found");
  if (result.data?.code === "23505" || result.data?.code === "23503") return fail(409, conflict);
  console.error(`Database ${result.status} ${result.data?.code ?? ""}`);
  return fail(502, "db_error");
}

export function createHandler(deps: Deps) {
  const accessOf = async (db: Db, tenantId: string, userId: string): Promise<Access | null> => {
    const r = await db(`memberships?tenant_id=eq.${tenantId}&user_id=eq.${userId}&select=role:roles(${ROLE_SELECT})`);
    const role = r.data?.[0]?.role;
    return r.ok && role ? { role: roleOf(role), permissions: permissionsOf(role) } : null;
  };
  const getTenant = async (db: Db, id: string) => (await db(`tenants?id=eq.${id}&select=*`)).data?.[0];
  const getRole = async (db: Db, tenantId: string, id: string) => {
    const r = await db(`roles?id=eq.${id}&tenant_id=eq.${tenantId}&select=${ROLE_SELECT},members:memberships(count)`);
    return r.data?.[0];
  };
  const shapeRole = (r: any) => ({
    ...roleOf(r),
    permissions: permissionsOf(r),
    member_count: r.members?.[0]?.count ?? 0,
  });
  const page = (query: URLSearchParams) => {
    const n = Number(query.get("page") ?? 1);
    const size = Number(query.get("page_size") ?? 50);
    return Number.isInteger(n) && n >= 1 && Number.isInteger(size) && size >= 1 && size <= 200 ? { n, size } : null;
  };

  /** Runs `then` for a signed-in member holding `key` (or any one of the keys). */
  const guarded =
    (keys: string[], then: (ctx: Ctx & { access: Access }) => Promise<Response>) => async (ctx: Ctx) => {
      if (!UUID.test(ctx.params[0])) return fail(400, "invalid_input");
      const access = await accessOf(ctx.db, ctx.params[0], ctx.user.id);
      if (!access || (keys.length && !keys.some((key) => holds(access, key)))) return fail(403, "forbidden");
      return then({ ...ctx, access });
    };

  const routes: Route[] = [
    ["GET", /^\/permissions$/, async () =>
      reply(200, { items: PERMISSIONS.map((key) => ({ key, group: key.split(".")[0] })) })],

    ["GET", /^\/me$/, async ({ user, db }) => {
      const [mine, invited] = await Promise.all([
        db(`memberships?user_id=eq.${user.id}&select=tenant:tenants(id,name),role:roles(${ROLE_SELECT})`),
        db(`invitations?email=eq.${q(user.email)}&status=eq.PENDING&select=id,tenant_id,created_at,tenant:tenants(name),role:roles(name)&order=created_at.desc`),
      ]);
      if (!mine.ok) return dbFail(mine);
      if (!invited.ok) return dbFail(invited);
      return reply(200, {
        user: { id: user.id, email: user.email },
        tenants: mine.data.map((m: any) => ({
          id: m.tenant.id,
          name: m.tenant.name,
          role: roleOf(m.role),
          permissions: permissionsOf(m.role),
        })),
        invitations: invited.data.map((i: any) => ({
          id: i.id,
          tenant_id: i.tenant_id,
          tenant_name: i.tenant.name,
          role_name: i.role.name,
          created_at: i.created_at,
        })),
      });
    }],

    ["POST", /^\/tenants$/, async ({ user, db, body }) => {
      const f = tenantFields(body, false);
      if (!f) return fail(400, "invalid_input");
      const made = await db("rpc/create_tenant", {
        method: "POST",
        body: {
          p_name: f.name,
          p_legal_name: f.legal_name ?? null,
          p_npwp: f.npwp ?? null,
          p_address: f.address ?? null,
          p_is_pkp: f.is_pkp ?? false,
          p_user_id: user.id,
          p_email: user.email,
        },
      });
      if (!made.ok) return dbFail(made);
      return reply(201, await getTenant(db, made.data));
    }],

    ["GET", new RegExp(`^/tenants/${ID}$`), guarded([], async ({ db, params }) => {
      const tenant = await getTenant(db, params[0]);
      return tenant ? reply(200, tenant) : fail(404, "not_found");
    })],

    ["PATCH", new RegExp(`^/tenants/${ID}$`), guarded(["tenant.settings.manage"], async ({ db, params, body }) => {
      const f = tenantFields(body, true);
      if (!f || !Object.keys(f).length) return fail(400, "invalid_input");
      const r = await db(`tenants?id=eq.${params[0]}`, { method: "PATCH", body: { ...f, updated_at: new Date().toISOString() }, one: true });
      return r.ok ? reply(200, r.data) : dbFail(r);
    })],

    ["GET", new RegExp(`^/tenants/${ID}/access$`), guarded([], async ({ user, access, params }) =>
      reply(200, { tenant_id: params[0], user_id: user.id, email: user.email, role: access.role, permissions: access.permissions }))],

    ["GET", new RegExp(`^/tenants/${ID}/members$`), guarded(["tenant.members.read"], async ({ db, params, query }) => {
      const p = page(query);
      if (!p) return fail(400, "invalid_input");
      const r = await db(`memberships?tenant_id=eq.${params[0]}&select=${MEMBER_SELECT}&order=created_at.asc`);
      if (!r.ok) return dbFail(r);
      // ponytail: whole list fetched, then sliced; a company has tens of members. Use range headers if that changes.
      return reply(200, { items: r.data.slice((p.n - 1) * p.size, p.n * p.size), total: r.data.length });
    })],

    ["PATCH", new RegExp(`^/tenants/${ID}/members/${ID}$`), guarded(["tenant.members.manage"], async ({ db, access, params, body }) => {
      const [tenantId, userId] = params;
      if (!UUID.test(userId) || !UUID.test(String(body?.role_id ?? ""))) return fail(400, "invalid_input");
      const target = (await db(`memberships?tenant_id=eq.${tenantId}&user_id=eq.${userId}&select=${MEMBER_SELECT}`)).data?.[0];
      if (!target) return fail(404, "not_found");
      const role = await getRole(db, tenantId, body.role_id);
      if (!role) return fail(404, "not_found");
      // Only an Owner makes an Owner, or changes one.
      if ((role.is_system || target.role.is_system) && !isOwner(access)) return fail(403, "forbidden");
      // Nobody hands out, or takes from someone, more than they hold themselves.
      if (exceeds(access, permissionsOf(role))) return fail(403, "forbidden");
      if (exceeds(access, permissionsOf(await getRole(db, tenantId, target.role.id)))) return fail(403, "forbidden");
      const r = await db(`memberships?tenant_id=eq.${tenantId}&user_id=eq.${userId}&select=${MEMBER_SELECT}`, {
        method: "PATCH",
        body: { role_id: role.id },
        one: true,
      });
      return r.ok ? reply(200, r.data) : dbFail(r);
    })],

    // Anyone may leave; removing somebody else needs tenant.members.manage.
    ["DELETE", new RegExp(`^/tenants/${ID}/members/${ID}$`), guarded([], async ({ db, user, access, params }) => {
      const [tenantId, userId] = params;
      if (!UUID.test(userId)) return fail(400, "invalid_input");
      if (userId !== user.id) {
        if (!holds(access, "tenant.members.manage")) return fail(403, "forbidden");
        const target = (await db(`memberships?tenant_id=eq.${tenantId}&user_id=eq.${userId}&select=${MEMBER_SELECT}`)).data?.[0];
        if (!target) return fail(404, "not_found");
        if (target.role.is_system && !isOwner(access)) return fail(403, "forbidden");
        if (exceeds(access, permissionsOf(await getRole(db, tenantId, target.role.id)))) return fail(403, "forbidden");
      }
      const r = await db(`memberships?tenant_id=eq.${tenantId}&user_id=eq.${userId}`, { method: "DELETE" });
      return r.ok ? reply(200, { ok: true }) : dbFail(r);
    })],

    ["GET", new RegExp(`^/tenants/${ID}/invitations$`), guarded(["tenant.members.manage"], async ({ db, params }) => {
      const r = await db(`invitations?tenant_id=eq.${params[0]}&status=eq.PENDING&select=*&order=created_at.desc`);
      return r.ok ? reply(200, { items: r.data, total: r.data.length }) : dbFail(r);
    })],

    ["POST", new RegExp(`^/tenants/${ID}/invitations$`), guarded(["tenant.members.manage"], async ({ db, user, access, params, body }) => {
      const email = String(body?.email ?? "").trim().toLowerCase();
      if (!EMAIL.test(email) || email.length > 254 || !UUID.test(String(body?.role_id ?? ""))) return fail(400, "invalid_input");
      const role = await getRole(db, params[0], body.role_id);
      if (!role) return fail(404, "not_found");
      if ((role.is_system && !isOwner(access)) || exceeds(access, permissionsOf(role))) return fail(403, "forbidden");
      const member =await db(`memberships?tenant_id=eq.${params[0]}&email=eq.${q(email)}&select=user_id`);
      if (!member.ok) return dbFail(member);
      if (member.data.length) return fail(409, "already_member");
      const r = await db("invitations", {
        method: "POST",
        body: { tenant_id: params[0], email, role_id: role.id, invited_by: user.id },
        one: true,
      });
      return r.ok ? reply(201, r.data) : dbFail(r, "already_invited");
    })],

    ["DELETE", new RegExp(`^/tenants/${ID}/invitations/${ID}$`), guarded(["tenant.members.manage"], async ({ db, params }) => {
      if (!UUID.test(params[1])) return fail(400, "invalid_input");
      const r = await db(`invitations?id=eq.${params[1]}&tenant_id=eq.${params[0]}&status=eq.PENDING`, {
        method: "PATCH",
        body: { status: "REVOKED" },
      });
      if (!r.ok) return dbFail(r);
      return r.data.length ? reply(200, { ok: true }) : fail(404, "not_found");
    })],

    ["POST", new RegExp(`^/invitations/${ID}/accept$`), async ({ db, user, params }) => {
      if (!UUID.test(params[0])) return fail(400, "invalid_input");
      const r = await db("rpc/accept_invitation", {
        method: "POST",
        body: { p_invitation_id: params[0], p_user_id: user.id, p_email: user.email },
      });
      return r.ok ? reply(200, { tenant_id: r.data }) : dbFail(r);
    }],

    ["POST", new RegExp(`^/invitations/${ID}/decline$`), async ({ db, user, params }) => {
      if (!UUID.test(params[0])) return fail(400, "invalid_input");
      const r = await db(`invitations?id=eq.${params[0]}&email=eq.${q(user.email)}&status=eq.PENDING`, {
        method: "PATCH",
        body: { status: "DECLINED" },
      });
      if (!r.ok) return dbFail(r);
      return r.data.length ? reply(200, { ok: true }) : fail(404, "not_found");
    }],

    ["GET", new RegExp(`^/tenants/${ID}/roles$`), guarded(["tenant.members.read", "tenant.roles.manage"], async ({ db, params }) => {
      const r = await db(`roles?tenant_id=eq.${params[0]}&select=${ROLE_SELECT},members:memberships(count)&order=created_at.asc`);
      return r.ok ? reply(200, { items: r.data.map(shapeRole) }) : dbFail(r);
    })],

    ["POST", new RegExp(`^/tenants/${ID}/roles$`), guarded(["tenant.roles.manage"], async ({ db, access, params, body }) => {
      const name = text(body?.name, 50);
      const permissions = permissionList(body?.permissions);
      if (!name || !permissions) return fail(400, "invalid_input");
      if (exceeds(access, permissions)) return fail(403, "forbidden");
      const made = await db("rpc/create_role", {
        method: "POST",
        body: { p_tenant_id: params[0], p_name: name, p_permissions: permissions },
      });
      if (!made.ok) return dbFail(made, "role_name_taken");
      return reply(201, shapeRole(await getRole(db, params[0], made.data)));
    })],

    ["PATCH", new RegExp(`^/tenants/${ID}/roles/${ID}$`), guarded(["tenant.roles.manage"], async ({ db, access, params, body }) => {
      const [tenantId, roleId] = params;
      if (!UUID.test(roleId)) return fail(400, "invalid_input");
      const name = body?.name === undefined ? null : text(body.name, 50);
      const permissions = body?.permissions === undefined ? null : permissionList(body.permissions);
      if ((body?.name === undefined && body?.permissions === undefined) || (body?.name !== undefined && !name) ||
          (body?.permissions !== undefined && !permissions)) return fail(400, "invalid_input");
      const role = await getRole(db, tenantId, roleId);
      if (!role) return fail(404, "not_found");
      if (role.is_system) return fail(403, "role_locked");
      if (exceeds(access, permissionsOf(role)) || (permissions && exceeds(access, permissions))) return fail(403, "forbidden");
      const r = await db("rpc/update_role", {
        method: "POST",
        body: { p_role_id: roleId, p_name: name, p_permissions: permissions },
      });
      if (!r.ok) return dbFail(r, "role_name_taken");
      return reply(200, shapeRole(await getRole(db, tenantId, roleId)));
    })],

    ["DELETE", new RegExp(`^/tenants/${ID}/roles/${ID}$`), guarded(["tenant.roles.manage"], async ({ db, access, params }) => {
      const [tenantId, roleId] = params;
      if (!UUID.test(roleId)) return fail(400, "invalid_input");
      const role = await getRole(db, tenantId, roleId);
      if (!role) return fail(404, "not_found");
      if (role.is_system) return fail(403, "role_locked");
      if (exceeds(access, permissionsOf(role))) return fail(403, "forbidden");
      if (shapeRole(role).member_count > 0) return fail(409, "role_in_use");
      const r = await db(`roles?id=eq.${roleId}&tenant_id=eq.${tenantId}`, { method: "DELETE" });
      return r.ok ? reply(200, { ok: true }) : dbFail(r, "role_in_use");
    })],
  ];

  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();

    // Without the identity project nobody can be recognised, so the service stays off.
    if (!deps.env("IDENTITY_SUPABASE_URL") || !deps.env("IDENTITY_SUPABASE_ANON_KEY")) {
      return fail(503, "tenant_disabled");
    }
    const user = await signedInUser(request, deps);
    if (!user) return fail(401, "not_signed_in");

    const base = deps.env("SUPABASE_URL");
    const serviceKey = deps.env("SUPABASE_SERVICE_ROLE_KEY");
    if (!base || !serviceKey) return fail(500, "not_configured");

    const url = new URL(request.url);
    // The path after the function name: /functions/v1/tenant/<route>.
    const path = url.pathname.replace(/^.*?\/tenant(?=\/|$)/, "").replace(/\/+$/, "") || "/";
    let matched = false;
    for (const [method, pattern, run] of routes) {
      const m = pattern.exec(path);
      if (!m) continue;
      matched = true;
      if (method !== request.method) continue;

      const db: Db = async (target, init = {}) => {
        const response = await deps
          .fetch(`${base}/rest/v1/${target}`, {
            method: init.method ?? "GET",
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              "Content-Type": "application/json",
              ...(init.method && init.method !== "GET" && init.method !== "DELETE"
                ? { Prefer: "return=representation" }
                : {}),
              // One object back instead of a list.
              ...(init.one ? { Accept: "application/vnd.pgrst.object+json" } : {}),
            },
            body: init.body === undefined ? undefined : JSON.stringify(init.body),
          })
          .catch(() => null);
        if (!response) return { ok: false, status: 502, data: null };
        const data = await response.json().catch(() => null);
        return { ok: response.ok, status: response.status, data };
      };
      const body = request.method === "GET" || request.method === "DELETE" ? null : await request.json().catch(() => null);
      return run({ user, db, body, query: url.searchParams, params: m.slice(1) });
    }
    return matched ? fail(405, "method_not_allowed") : fail(404, "not_found");
  };
}
