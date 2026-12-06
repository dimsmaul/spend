import { beforeEach, describe, expect, it } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/migrations/0001_tenant.sql", import.meta.url), "utf8");
const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";

let db: PGlite;
let tenant: string;
const q = async (text: string, params: unknown[] = []) => (await db.query<any>(text, params)).rows;
const roleId = async (name: string) =>
  (await q("select id from roles where tenant_id = $1 and name = $2", [tenant, name]))[0].id;
const perms = async (name: string) =>
  (await q("select permission from role_permissions where role_id = $1 order by 1", [await roleId(name)])).map(
    (r) => r.permission as string,
  );
const fails = async (text: string, params: unknown[], message: string) => {
  let error: any;
  try {
    await db.query(text, params);
  } catch (e) {
    error = e;
  }
  expect(String(error?.message)).toContain(message);
};

beforeEach(async () => {
  db = new PGlite();
  await db.exec(sql);
  tenant = (await q("select create_tenant('Acme', null, null, null, true, $1, 'Owner@Example.com') as id", [U1]))[0].id;
});

describe("create_tenant", () => {
  it("creates 4 roles, the Owner membership and the permissions from the contract", async () => {
    const roles = await q("select name, is_system from roles where tenant_id = $1 order by name", [tenant]);
    expect(roles).toEqual([
      { name: "Accountant", is_system: false },
      { name: "Admin", is_system: false },
      { name: "Owner", is_system: true },
      { name: "Viewer", is_system: false },
    ]);
    const members = await q("select user_id, email, role_id from memberships where tenant_id = $1", [tenant]);
    expect(members).toEqual([{ user_id: U1, email: "owner@example.com", role_id: await roleId("Owner") }]);

    const all = await perms("Owner");
    expect(all).toHaveLength(18);
    expect(await perms("Admin")).toEqual(all);
    const accountant = await perms("Accountant");
    expect(accountant).toEqual(all.filter((p) => p.startsWith("finance.") || p === "tenant.members.read"));
    expect(await perms("Viewer")).toEqual(all.filter((p) => p.endsWith(".read")));
  });

  it("has RLS on every table", async () => {
    const rows = await q(
      "select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity",
    );
    expect(rows).toEqual([]);
  });
});

describe("accept_invitation", () => {
  const invite = async (email: string) =>
    (
      await q("insert into invitations (tenant_id, email, role_id) values ($1, $2, $3) returning id", [
        tenant,
        email,
        await roleId("Viewer"),
      ])
    )[0].id;

  it("adds the membership and marks the invitation ACCEPTED", async () => {
    const id = await invite("two@example.com");
    const result = await q("select accept_invitation($1, $2, 'Two@Example.com') as t", [id, U2]);
    expect(result[0].t).toBe(tenant);
    expect((await q("select status from invitations where id = $1", [id]))[0].status).toBe("ACCEPTED");
    expect(await q("select role_id from memberships where tenant_id = $1 and user_id = $2", [tenant, U2])).toEqual([
      { role_id: await roleId("Viewer") },
    ]);
    await fails("select accept_invitation($1, $2, 'two@example.com')", [id, U2], "not_pending");
  });

  it("refuses another email and leaves the invitation pending", async () => {
    const id = await invite("two@example.com");
    await fails("select accept_invitation($1, $2, 'other@example.com')", [id, U2], "email_mismatch");
    expect((await q("select status from invitations where id = $1", [id]))[0].status).toBe("PENDING");
    expect(await q("select 1 from memberships where user_id = $1", [U2])).toEqual([]);
  });

  it("allows one pending invitation per email and tenant", async () => {
    await invite("two@example.com");
    await fails(
      "insert into invitations (tenant_id, email, role_id) values ($1, 'two@example.com', $2)",
      [tenant, await roleId("Viewer")],
      "invitations_one_pending",
    );
    await q("update invitations set status = 'REVOKED'");
    await invite("two@example.com");
  });
});

describe("last Owner guard", () => {
  it("refuses to delete or demote the last Owner", async () => {
    await fails("delete from memberships where user_id = $1", [U1], "last_owner");
    await fails("update memberships set role_id = $1 where user_id = $2", [await roleId("Viewer"), U1], "last_owner");
  });

  it("allows it once another Owner exists", async () => {
    await db.query("insert into memberships (tenant_id, user_id, email, role_id) values ($1, $2, 'two@example.com', $3)", [
      tenant,
      U2,
      await roleId("Owner"),
    ]);
    await db.query("update memberships set role_id = $1 where user_id = $2", [await roleId("Viewer"), U1]);
    await fails("delete from memberships where user_id = $1", [U2], "last_owner");
  });

  it("still lets a tenant delete cascade through the locked guard", async () => {
    await db.query("delete from tenants where id = $1", [tenant]);
    expect(await q("select 1 from memberships where tenant_id = $1", [tenant])).toEqual([]);
  });

  it("locks the tenant row before checking for another Owner", () => {
    expect(sql).toContain("perform 1 from tenants where id = old.tenant_id for update;");
  });
});

describe("function privileges", () => {
  it("are revoked from public, anon and authenticated", async () => {
    const fresh = new PGlite();
    await fresh.exec("create role anon; create role authenticated;");
    await fresh.exec(sql);
    for (const role of ["anon", "authenticated", "public"]) {
      const r = await fresh.query<any>(
        "select has_function_privilege($1, 'create_role(uuid,text,text[])', 'execute') as ok",
        [role],
      );
      expect(r.rows[0].ok).toBe(false);
    }
  });
});

describe("roles", () => {
  it("create_role and update_role keep permissions in step", async () => {
    const id = (
      await q("select create_role($1, 'Clerk', array['tenant.members.read', 'tenant.members.read']) as id", [tenant])
    )[0].id;
    await db.query("select update_role($1, null, array['finance.tax.read'])", [id]);
    await db.query("select update_role($1, 'Clerk 2', null)", [id]);
    expect(await q("select name from roles where id = $1", [id])).toEqual([{ name: "Clerk 2" }]);
    expect(await q("select permission from role_permissions where role_id = $1", [id])).toEqual([
      { permission: "finance.tax.read" },
    ]);
    await fails("select create_role($1, 'clerk 2', array[]::text[])", [tenant], "roles_tenant_name");
  });
});
