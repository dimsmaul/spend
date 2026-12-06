import { beforeEach, describe, expect, it } from "bun:test";
import { createHandler } from "./handler";
import { PERMISSIONS } from "./permissions";

const T = "aaaaaaaa-0000-0000-0000-000000000001";
const OTHER_T = "aaaaaaaa-0000-0000-0000-000000000002";
const R_OWNER = "bbbbbbbb-0000-0000-0000-000000000001";
const R_ADMIN = "bbbbbbbb-0000-0000-0000-000000000002";
const R_VIEWER = "bbbbbbbb-0000-0000-0000-000000000003";
const R_EMPTY = "bbbbbbbb-0000-0000-0000-000000000004";
const OWNER = "11111111-1111-1111-1111-111111111111";
const ADMIN = "22222222-2222-2222-2222-222222222222";
const VIEWER = "33333333-3333-3333-3333-333333333333";
const OUTSIDER = "44444444-4444-4444-4444-444444444444";
const MGR = "55555555-5555-5555-5555-555555555555";
const R_MGR = "bbbbbbbb-0000-0000-0000-000000000005";
const INV ="cccccccc-0000-0000-0000-000000000001";

const identities: Record<string, any> = {
  owner: { id: OWNER, email: "Owner@Example.com", email_confirmed_at: "x" },
  admin: { id: ADMIN, email: "admin@example.com", email_confirmed_at: "x" },
  viewer: { id: VIEWER, email: "viewer@example.com", email_confirmed_at: "x" },
  outsider: { id: OUTSIDER, email: "new@example.com", email_confirmed_at: "x" },
  mgr: { id: MGR, email: "mgr@example.com", email_confirmed_at: "x" },
  unconfirmed: { id: OUTSIDER, email: "new@example.com" },
};

// A small in-memory stand-in for PostgREST and the SQL functions, enough for this service.
function setup() {
  const env: Record<string, string | undefined> = {
    IDENTITY_SUPABASE_URL: "https://identity.example",
    IDENTITY_SUPABASE_ANON_KEY: "anon",
    SUPABASE_URL: "https://tenant.example",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
  };
  const all = PERMISSIONS as readonly string[];
  const roles: any[] = [
    { id: R_OWNER, tenant_id: T, name: "Owner", is_system: true, perms: [...all] },
    { id: R_ADMIN, tenant_id: T, name: "Admin", is_system: false, perms: [...all] },
    { id: R_VIEWER, tenant_id: T, name: "Viewer", is_system: false, perms: all.filter((p) => p.endsWith(".read")) },
    { id: R_EMPTY, tenant_id: T, name: "Empty", is_system: false, perms: [] },
  ];
  const tenants: any[] = [
    { id: T, name: "Acme", legal_name: null, npwp: null, address: null, is_pkp: false },
    { id: OTHER_T, name: "Other", legal_name: null, npwp: null, address: null, is_pkp: false },
  ];
  const members: any[] = [
    { tenant_id: T, user_id: OWNER, email: "owner@example.com", role_id: R_OWNER, created_at: "2026-01-01" },
    { tenant_id: T, user_id: ADMIN, email: "admin@example.com", role_id: R_ADMIN, created_at: "2026-01-02" },
    { tenant_id: T, user_id: VIEWER, email: "viewer@example.com", role_id: R_VIEWER, created_at: "2026-01-03" },
  ];
  const invitations: any[] = [
    { id: INV, tenant_id: T, email: "new@example.com", role_id: R_VIEWER, invited_by: OWNER, status: "PENDING", created_at: "2026-02-01" },
  ];
  const calls: { method: string; path: string; body: any }[] = [];
  const hooks: { onRoleDelete?: () => void } = {};

  const roleEmbed = (r: any) => ({
    id: r.id,
    name: r.name,
    is_system: r.is_system,
    role_permissions: r.perms.map((permission: string) => ({ permission })),
    members: [{ count: members.filter((m) => m.role_id === r.id).length }],
  });
  const eq = (params: URLSearchParams, row: any) =>
    [...params].every(([k, v]) => !v.startsWith("eq.") || String(row[k]) === v.slice(3));
  const memberRow = (m: any) => ({ ...m, role: roleEmbed(roles.find((r) => r.id === m.role_id)), tenant: tenants.find((t) => t.id === m.tenant_id) });
  const lastOwnerRefused = (m: any, newRole?: string) =>
    roles.find((r) => r.id === m.role_id).is_system &&
    newRole !== m.role_id &&
    !roles.find((r) => r.id === newRole)?.is_system &&
    members.filter((o) => o.tenant_id === m.tenant_id && roles.find((r) => r.id === o.role_id).is_system).length === 1;
  const answer = (data: any, status = 200) => Response.json(data, { status });
  const refuse = (message: string, status = 400, code = "P0001") => Response.json({ message, code }, { status });

  const rest = (method: string, path: string, params: URLSearchParams, body: any, one: boolean) => {
    const table = path.split("?")[0];
    const pick = (rows: any[]) => (one ? answer(rows[0]) : answer(rows));
    if (table.startsWith("rpc/")) {
      if (table === "rpc/create_tenant") {
        tenants.push({ id: "aaaaaaaa-0000-0000-0000-0000000000ff", name: body.p_name, legal_name: body.p_legal_name, npwp: body.p_npwp, address: body.p_address, is_pkp: body.p_is_pkp });
        return answer("aaaaaaaa-0000-0000-0000-0000000000ff");
      }
      if (table === "rpc/accept_invitation") {
        const inv = invitations.find((i) => i.id === body.p_invitation_id);
        if (!inv) return refuse("not_found");
        if (inv.email !== body.p_email) return refuse("email_mismatch");
        if (inv.status !== "PENDING") return refuse("not_pending");
        inv.status = "ACCEPTED";
        members.push({ tenant_id: inv.tenant_id, user_id: body.p_user_id, email: inv.email, role_id: inv.role_id, created_at: "now" });
        return answer(inv.tenant_id);
      }
      if (table === "rpc/create_role") {
        if (roles.some((r) => r.tenant_id === body.p_tenant_id && r.name.toLowerCase() === body.p_name.toLowerCase())) return refuse("dup", 409, "23505");
        const id = `bbbbbbbb-0000-0000-0000-0000000001${roles.length}`;
        roles.push({ id, tenant_id: body.p_tenant_id, name: body.p_name, is_system: false, perms: body.p_permissions });
        return answer(id);
      }
      if (table === "rpc/update_role") {
        const r = roles.find((x) => x.id === body.p_role_id);
        if (body.p_name) r.name = body.p_name;
        if (body.p_permissions) r.perms = body.p_permissions;
        return answer(null);
      }
    }
    if (table === "tenants") {
      const rows = tenants.filter((t) => eq(params, t));
      if (method === "PATCH") Object.assign(rows[0], body);
      return pick(rows);
    }
    if (table === "memberships") {
      let rows = members.filter((m) => eq(params, m));
      if (method === "PATCH") {
        if (lastOwnerRefused(rows[0], body.role_id)) return refuse("last_owner");
        Object.assign(rows[0], body);
      }
      if (method === "DELETE") {
        if (lastOwnerRefused(rows[0])) return refuse("last_owner");
        for (const m of rows) members.splice(members.indexOf(m), 1);
        return new Response(null, { status: 204 });
      }
      return pick(rows.map(memberRow));
    }
    if (table === "roles") {
      const rows = roles.filter((r) => eq(params, r));
      if (method === "DELETE") {
        hooks.onRoleDelete?.();
        if (members.some((m) => rows.some((r) => r.id === m.role_id))) return refuse("fk", 409, "23503");
        for (const r of rows) roles.splice(roles.indexOf(r), 1);
        return new Response(null, { status: 204 });
      }
      return pick(rows.map(roleEmbed));
    }
    if (table === "invitations") {
      if (method === "POST") {
        if (invitations.some((i) => i.tenant_id === body.tenant_id && i.email === body.email && i.status === "PENDING")) return refuse("dup", 409, "23505");
        const row = { id: "cccccccc-0000-0000-0000-0000000000ff", status: "PENDING", created_at: "now", ...body };
        invitations.push(row);
        return answer(one ? row : [row], 201);
      }
      const rows = invitations.filter((i) => eq(params, i));
      if (method === "PATCH") for (const i of rows) Object.assign(i, body);
      return answer(
        method === "GET"
          ? rows.map((i) => ({ ...i, tenant: tenants.find((t) => t.id === i.tenant_id), role: roles.find((r) => r.id === i.role_id) }))
          : rows,
      );
    }
    return answer({}, 404);
  };

  const fakeFetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    if (u.startsWith("https://identity.example/auth/v1/user")) {
      expect(init.headers.apikey).toBe("anon");
      const who = identities[String(init.headers.authorization).replace("Bearer ", "")];
      return who ? Response.json(who) : new Response("no", { status: 401 });
    }
    expect(u.startsWith("https://tenant.example/rest/v1/")).toBe(true);
    expect(init.headers.Authorization).toBe("Bearer service-key");
    const path = u.replace("https://tenant.example/rest/v1/", "");
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, path, body });
    return rest(init.method, path, new URLSearchParams(path.split("?")[1] ?? ""), body, !!init.headers.Accept);
  }) as typeof fetch;

  const handle = createHandler({ env: (name) => env[name], fetch: fakeFetch });
  const send = async (as: string | null, method: string, path: string, body?: unknown) => {
    const response = await handle(
      new Request(`https://fn.example/functions/v1/tenant${path}`, {
        method,
        headers: as ? { authorization: `Bearer ${as}`, apikey: "pk" } : {},
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  };
  return { send, env, members, invitations, roles, tenants, calls, hooks };
}

/** Adds a user who holds members.manage and roles.manage only, in the limited role R_MGR. */
function addManager(s: ReturnType<typeof setup>) {
  s.roles.push({ id: R_MGR, tenant_id: T, name: "Manager", is_system: false, perms: ["tenant.members.read", "tenant.members.manage", "tenant.roles.manage"] });
  s.members.push({ tenant_id: T, user_id: MGR, email: "mgr@example.com", role_id: R_MGR, created_at: "2026-01-04" });
}

let s: ReturnType<typeof setup>;
beforeEach(() => {
  s = setup();
});

describe("gate", () => {
  it("answers CORS preflight", async () => {
    const r = await createHandler({ env: () => undefined, fetch })(new Request("https://x", { method: "OPTIONS" }));
    expect(r.status).toBe(204);
    expect(r.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, PATCH, DELETE, OPTIONS");
  });

  it("is disabled without the identity secrets", async () => {
    delete s.env.IDENTITY_SUPABASE_URL;
    expect(await s.send("owner", "GET", "/me")).toEqual({ status: 503, body: { error: "tenant_disabled" } });
    s.env.IDENTITY_SUPABASE_URL = "https://identity.example";
    delete s.env.IDENTITY_SUPABASE_ANON_KEY;
    expect((await s.send("owner", "GET", "/me")).status).toBe(503);
  });

  it("refuses missing, unknown and unconfirmed tokens", async () => {
    expect(await s.send(null, "GET", "/me")).toEqual({ status: 401, body: { error: "not_signed_in" } });
    expect((await s.send("nobody", "GET", "/me")).status).toBe(401);
    expect((await s.send("unconfirmed", "GET", "/me")).status).toBe(401);
  });

  it("reports 500 without the database secrets, 404 for unknown routes, 405 for wrong methods", async () => {
    expect((await s.send("owner", "GET", "/nope")).body).toEqual({ error: "not_found" });
    expect((await s.send("owner", "PUT", "/me")).status).toBe(405);
    delete s.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(await s.send("owner", "GET", "/me")).toEqual({ status: 500, body: { error: "not_configured" } });
  });
});

describe("catalogue, me and tenants", () => {
  it("lists permissions with their group", async () => {
    const r = await s.send("viewer", "GET", "/permissions");
    expect(r.body.items).toHaveLength(18);
    expect(r.body.items[0]).toEqual({ key: "tenant.settings.manage", group: "tenant" });
    expect(r.body.items.at(-1).group).toBe("finance");
  });

  it("returns my tenants with role and permissions, and my pending invitations by email", async () => {
    const owner = await s.send("owner", "GET", "/me");
    expect(owner.body.user).toEqual({ id: OWNER, email: "owner@example.com" });
    expect(owner.body.tenants).toHaveLength(1);
    expect(owner.body.tenants[0]).toMatchObject({ id: T, name: "Acme", role: { id: R_OWNER, name: "Owner", is_system: true } });
    expect(owner.body.tenants[0].permissions).toHaveLength(18);
    expect(owner.body.invitations).toEqual([]);

    const guest = await s.send("outsider", "GET", "/me");
    expect(guest.body.tenants).toEqual([]);
    expect(guest.body.invitations).toEqual([
      { id: INV, tenant_id: T, tenant_name: "Acme", role_name: "Viewer", created_at: "2026-02-01" },
    ]);
  });

  it("creates a tenant for the caller and validates the input", async () => {
    const ok = await s.send("outsider", "POST", "/tenants", { name: " New Co ", npwp: "01.234.567.8-901.000", is_pkp: true });
    expect(ok.status).toBe(201);
    expect(ok.body.name).toBe("New Co");
    expect(s.calls.find((c) => c.path === "rpc/create_tenant")!.body).toMatchObject({
      p_name: "New Co",
      p_npwp: "012345678901000",
      p_is_pkp: true,
      p_user_id: OUTSIDER,
      p_email: "new@example.com",
    });
    for (const bad of [{}, { name: "" }, { name: "x".repeat(201) }, { name: "a", npwp: "123" }, { name: "a", npwp: "1".repeat(17) }, { name: "a", is_pkp: "yes" }]) {
      expect((await s.send("outsider", "POST", "/tenants", bad)).body).toEqual({ error: "invalid_input" });
    }
    expect((await s.send("outsider", "POST", "/tenants")).status).toBe(400);
  });

  it("shows a tenant to members only", async () => {
    expect((await s.send("viewer", "GET", `/tenants/${T}`)).body.name).toBe("Acme");
    expect(await s.send("outsider", "GET", `/tenants/${T}`)).toEqual({ status: 403, body: { error: "forbidden" } });
    expect((await s.send("owner", "GET", "/tenants/not-a-uuid")).status).toBe(404);
    expect((await s.send("owner", "GET", `/tenants/${"a".repeat(36)}`)).status).toBe(400);
  });

  it("edits the profile with tenant.settings.manage only", async () => {
    const ok = await s.send("admin", "PATCH", `/tenants/${T}`, { name: "Acme 2", is_pkp: true, npwp: null });
    expect(ok.body).toMatchObject({ id: T, name: "Acme 2", is_pkp: true });
    expect(s.calls.at(-1)!.body.updated_at).toBeTruthy();
    expect((await s.send("viewer", "PATCH", `/tenants/${T}`, { name: "x" })).status).toBe(403);
    expect((await s.send("admin", "PATCH", `/tenants/${T}`, { name: "" })).status).toBe(400);
    expect((await s.send("admin", "PATCH", `/tenants/${T}`, {})).status).toBe(400);
  });

  it("answers the access question for the finance service", async () => {
    const r = await s.send("viewer", "GET", `/tenants/${T}/access`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ tenant_id: T, user_id: VIEWER, email: "viewer@example.com", role: { id: R_VIEWER, name: "Viewer", is_system: false } });
    expect(r.body.permissions).toContain("finance.reports.read");
    expect(r.body.permissions).not.toContain("finance.journals.manage");
    expect((await s.send("outsider", "GET", `/tenants/${T}/access`)).status).toBe(403);
    expect((await s.send(null, "GET", `/tenants/${T}/access`)).status).toBe(401);
  });
});

describe("members", () => {
  it("lists members with members.read, paginated", async () => {
    const r = await s.send("viewer", "GET", `/tenants/${T}/members`);
    expect(r.body.total).toBe(3);
    expect(r.body.items.map((m: any) => m.email)).toEqual(["owner@example.com", "admin@example.com", "viewer@example.com"]);
    expect(r.body.items[0].role).toMatchObject({ name: "Owner", is_system: true });
    const second = await s.send("viewer", "GET", `/tenants/${T}/members?page=2&page_size=2`);
    expect(second.body.items).toHaveLength(1);
    expect((await s.send("viewer", "GET", `/tenants/${T}/members?page_size=500`)).status).toBe(400);
    expect((await s.send("outsider", "GET", `/tenants/${T}/members`)).status).toBe(403);
  });

  it("changes a role with members.manage", async () => {
    const r = await s.send("admin", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_EMPTY });
    expect(r.status).toBe(200);
    expect(r.body.role.id).toBe(R_EMPTY);
    expect((await s.send("viewer", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_ADMIN })).status).toBe(403);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: "x" })).status).toBe(400);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${OUTSIDER}`, { role_id: R_EMPTY })).status).toBe(404);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: OTHER_T })).status).toBe(404);
  });

  it("lets only an Owner make, change or remove an Owner", async () => {
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_OWNER })).body).toEqual({ error: "forbidden" });
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${OWNER}`, { role_id: R_ADMIN })).status).toBe(403);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/members/${OWNER}`)).status).toBe(403);
    expect((await s.send("owner", "PATCH", `/tenants/${T}/members/${ADMIN}`, { role_id: R_OWNER })).status).toBe(200);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${OWNER}`, { role_id: R_ADMIN })).status).toBe(200);
  });

  it("keeps the last Owner", async () => {
    expect((await s.send("owner", "PATCH", `/tenants/${T}/members/${OWNER}`, { role_id: R_ADMIN })).body).toEqual({ error: "last_owner" });
    expect((await s.send("owner", "DELETE", `/tenants/${T}/members/${OWNER}`)).body).toEqual({ error: "last_owner" });
  });

  it("removes members, and lets anyone leave", async () => {
    expect((await s.send("viewer", "DELETE", `/tenants/${T}/members/${ADMIN}`)).status).toBe(403);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/members/${VIEWER}`)).body).toEqual({ ok: true });
    expect(s.members.some((m) => m.user_id === VIEWER)).toBe(false);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/members/${VIEWER}`)).status).toBe(404);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/members/${ADMIN}`)).body).toEqual({ ok: true });
    expect((await s.send("outsider", "DELETE", `/tenants/${T}/members/${OUTSIDER}`)).status).toBe(403);
  });
});

describe("privilege escalation", () => {
  beforeEach(() => addManager(s));
  const forbidden = { error: "forbidden" };

  it("refuses self-promotion and promoting others beyond the caller's own permissions", async () => {
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/members/${MGR}`, { role_id: R_ADMIN })).body).toEqual(forbidden);
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_ADMIN })).body).toEqual(forbidden);
    // Viewer currently holds finance reads the manager lacks, so cannot be changed by them.
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_EMPTY })).body).toEqual(forbidden);
    s.members.push({ tenant_id: T, user_id: OUTSIDER, email: "new@example.com", role_id: R_EMPTY, created_at: "now" });
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/members/${OUTSIDER}`, { role_id: R_MGR })).status).toBe(200);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${VIEWER}`, { role_id: R_ADMIN })).status).toBe(200);
  });

  it("refuses inviting someone as a role beyond the caller", async () => {
    expect((await s.send("mgr", "POST", `/tenants/${T}/invitations`, { email: "a2@example.com", role_id: R_ADMIN })).body).toEqual(forbidden);
    expect((await s.send("mgr", "POST", `/tenants/${T}/invitations`, { email: "a2@example.com", role_id: R_EMPTY })).status).toBe(201);
    expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: "a3@example.com", role_id: R_ADMIN })).status).toBe(201);
  });

  it("refuses demoting or removing a member more powerful than the caller, but lets them leave", async () => {
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/members/${ADMIN}`, { role_id: R_EMPTY })).body).toEqual(forbidden);
    expect((await s.send("mgr", "DELETE", `/tenants/${T}/members/${ADMIN}`)).body).toEqual(forbidden);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/members/${MGR}`, { role_id: R_EMPTY })).status).toBe(200);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/members/${MGR}`)).body).toEqual({ ok: true });
  });

  it("lets a limited member leave", async () => {
    expect((await s.send("mgr", "DELETE", `/tenants/${T}/members/${MGR}`)).body).toEqual({ ok: true });
  });

  it("refuses creating or editing roles beyond the caller", async () => {
    expect((await s.send("mgr", "POST", `/tenants/${T}/roles`, { name: "Big", permissions: ["finance.tax.read"] })).body).toEqual(forbidden);
    expect((await s.send("mgr", "POST", `/tenants/${T}/roles`, { name: "Small", permissions: ["tenant.members.read"] })).status).toBe(201);
    // editing the caller's own role to add permissions
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/roles/${R_MGR}`, { permissions: [...PERMISSIONS] })).body).toEqual(forbidden);
    // editing / deleting a role that currently exceeds the caller
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/roles/${R_ADMIN}`, { name: "Nope" })).body).toEqual(forbidden);
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/roles/${R_VIEWER}`, { permissions: [] })).body).toEqual(forbidden);
    expect((await s.send("mgr", "DELETE", `/tenants/${T}/roles/${R_VIEWER}`)).body).toEqual(forbidden);
    expect((await s.send("mgr", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, { permissions: ["tenant.members.read"] })).status).toBe(200);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_MGR}`, { permissions: [...PERMISSIONS] })).status).toBe(200);
  });
});

describe("invitations", () => {
  it("invites by email with members.manage", async () => {
    const r = await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: " Fresh@Example.com ", role_id: R_VIEWER });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tenant_id: T, email: "fresh@example.com", role_id: R_VIEWER, status: "PENDING", invited_by: ADMIN });
    expect((await s.send("viewer", "POST", `/tenants/${T}/invitations`, { email: "a@b.co", role_id: R_VIEWER })).status).toBe(403);
    for (const bad of [{ email: "nope", role_id: R_VIEWER }, { email: "a@b.co", role_id: "x" }, {}]) {
      expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, bad)).status).toBe(400);
    }
    expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: "a@b.co", role_id: OTHER_T })).status).toBe(404);
  });

  it("refuses members and repeated invitations, and Owner invitations from non-Owners", async () => {
    expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: "viewer@example.com", role_id: R_VIEWER })).body).toEqual({ error: "already_member" });
    expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: "new@example.com", role_id: R_VIEWER })).body).toEqual({ error: "already_invited" });
    expect((await s.send("admin", "POST", `/tenants/${T}/invitations`, { email: "z@example.com", role_id: R_OWNER })).status).toBe(403);
    expect((await s.send("owner", "POST", `/tenants/${T}/invitations`, { email: "z@example.com", role_id: R_OWNER })).status).toBe(201);
  });

  it("lists and revokes pending invitations", async () => {
    const list = await s.send("admin", "GET", `/tenants/${T}/invitations`);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].id).toBe(INV);
    expect((await s.send("viewer", "GET", `/tenants/${T}/invitations`)).status).toBe(403);
    expect((await s.send("viewer", "DELETE", `/tenants/${T}/invitations/${INV}`)).status).toBe(403);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/invitations/${INV}`)).body).toEqual({ ok: true });
    expect(s.invitations[0].status).toBe("REVOKED");
    expect((await s.send("admin", "DELETE", `/tenants/${T}/invitations/${INV}`)).status).toBe(404);
  });

  it("is accepted by the invitee: joins the tenant, and shows up in /me", async () => {
    expect((await s.send("viewer", "POST", `/invitations/${INV}/accept`)).body).toEqual({ error: "email_mismatch" });
    expect(s.invitations[0].status).toBe("PENDING");
    expect(await s.send("outsider", "POST", `/invitations/${INV}/accept`)).toEqual({ status: 200, body: { tenant_id: T } });
    expect((await s.send("outsider", "GET", `/tenants/${T}/access`)).body.role.name).toBe("Viewer");
    expect((await s.send("outsider", "POST", `/invitations/${INV}/accept`)).body).toEqual({ error: "not_pending" });
    expect((await s.send("outsider", "POST", "/invitations/x/accept")).status).toBe(404);
    expect((await s.send("outsider", "POST", `/invitations/${"d".repeat(36)}/accept`)).status).toBe(400);
  });

  it("can be declined by the invitee only", async () => {
    expect((await s.send("viewer", "POST", `/invitations/${INV}/decline`)).status).toBe(404);
    expect((await s.send("outsider", "POST", `/invitations/${INV}/decline`)).body).toEqual({ ok: true });
    expect(s.invitations[0].status).toBe("DECLINED");
    expect((await s.send("outsider", "POST", `/invitations/${INV}/decline`)).status).toBe(404);
  });
});

describe("roles", () => {
  it("lists roles with permissions and member counts for members.read or roles.manage", async () => {
    const r = await s.send("viewer", "GET", `/tenants/${T}/roles`);
    expect(r.status).toBe(200);
    const viewer = r.body.items.find((x: any) => x.name === "Viewer");
    expect(viewer).toMatchObject({ id: R_VIEWER, is_system: false, member_count: 1 });
    expect(viewer.permissions).toContain("tenant.members.read");
    expect(r.body.items.find((x: any) => x.name === "Empty").member_count).toBe(0);
    expect((await s.send("outsider", "GET", `/tenants/${T}/roles`)).status).toBe(403);
    // Neither permission: refused.
    s.members.push({ tenant_id: T, user_id: OUTSIDER, email: "new@example.com", role_id: R_EMPTY, created_at: "x" });
    expect((await s.send("outsider", "GET", `/tenants/${T}/roles`)).status).toBe(403);
  });

  it("creates a role with roles.manage and known permissions only", async () => {
    const r = await s.send("admin", "POST", `/tenants/${T}/roles`, { name: " Clerk ", permissions: ["finance.tax.read", "finance.tax.read"] });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ name: "Clerk", is_system: false, permissions: ["finance.tax.read"], member_count: 0 });
    expect((await s.send("admin", "POST", `/tenants/${T}/roles`, { name: "clerk", permissions: [] })).body).toEqual({ error: "role_name_taken" });
    expect((await s.send("admin", "POST", `/tenants/${T}/roles`, { name: "X", permissions: ["made.up"] })).status).toBe(400);
    expect((await s.send("admin", "POST", `/tenants/${T}/roles`, { name: "X" })).status).toBe(400);
    expect((await s.send("admin", "POST", `/tenants/${T}/roles`, { name: "", permissions: [] })).status).toBe(400);
    expect((await s.send("viewer", "POST", `/tenants/${T}/roles`, { name: "Y", permissions: [] })).status).toBe(403);
  });

  it("edits a role, but never the Owner role", async () => {
    const r = await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, { permissions: ["finance.tax.read"] });
    expect(r.body).toMatchObject({ id: R_EMPTY, name: "Empty", permissions: ["finance.tax.read"] });
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, { name: "Renamed" })).body.name).toBe("Renamed");
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_OWNER}`, { name: "Boss" })).body).toEqual({ error: "role_locked" });
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, {})).status).toBe(400);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, { permissions: ["nope"] })).status).toBe(400);
    expect((await s.send("admin", "PATCH", `/tenants/${T}/roles/${OTHER_T}`, { name: "x" })).status).toBe(404);
    expect((await s.send("viewer", "PATCH", `/tenants/${T}/roles/${R_EMPTY}`, { name: "x" })).status).toBe(403);
  });

  it("deletes an unused role only", async () => {
    expect((await s.send("viewer", "DELETE", `/tenants/${T}/roles/${R_EMPTY}`)).status).toBe(403);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/roles/${R_OWNER}`)).body).toEqual({ error: "role_locked" });
    expect((await s.send("admin", "DELETE", `/tenants/${T}/roles/${R_VIEWER}`)).body).toEqual({ error: "role_in_use" });
    expect((await s.send("admin", "DELETE", `/tenants/${T}/roles/${R_EMPTY}`)).body).toEqual({ ok: true });
    expect(s.roles.some((r) => r.id === R_EMPTY)).toBe(false);
    expect((await s.send("admin", "DELETE", `/tenants/${T}/roles/${R_EMPTY}`)).status).toBe(404);
  });

  it("answers role_in_use when a member joins the role between the check and the delete", async () => {
    s.hooks.onRoleDelete = () => s.members.push({ tenant_id: T, user_id: OUTSIDER, email: "new@example.com", role_id: R_EMPTY, created_at: "now" });
    const r = await s.send("admin", "DELETE", `/tenants/${T}/roles/${R_EMPTY}`);
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "role_in_use" });
  });
});
