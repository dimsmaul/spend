import { describe, expect, it } from "bun:test";
import { createHandler } from "./handler";

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const GUEST = "33333333-3333-3333-3333-333333333333";
const OLD = "2026-11-01T00:00:00Z";
const NEW = "2026-12-02T00:00:00Z";

const users: Record<string, any> = {
  [ME]: { id: ME, email: "me@example.com", email_confirmed_at: "x", created_at: OLD },
  [OTHER]: { id: OTHER, email: "other@example.com", email_confirmed_at: "x", created_at: OLD },
  [GUEST]: { id: GUEST, email: "guest@example.com", user_metadata: { name: "Guest" } },
};

function setup(as: any = users[ME], inviteAnswer?: () => Response, listDown = false) {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://project.example",
    SUPABASE_SERVICE_ROLE_KEY: "service-key",
  };
  const writes: { method: string; path: string; body: any }[] = [];
  const fakeFetch = (async (url: any, init: any) => {
    const path = String(url).replace("https://project.example/auth/v1/", "");
    if (path === "user") return as ? Response.json(as) : new Response("no", { status: 401 });
    expect(init.headers.Authorization).toBe("Bearer service-key");
    if (init.method !== "GET") {
      writes.push({ method: init.method, path, body: init.body && JSON.parse(init.body) });
      if (path === "invite") return inviteAnswer?.() ?? Response.json({ id: GUEST });
      return Response.json({});
    }
    if (path.startsWith("admin/users?")) {
      return listDown ? new Response("", { status: 500 }) : Response.json({ users: Object.values(users) });
    }
    const user = users[path.split("/").at(-1)!];
    return user ? Response.json(user) : new Response("no", { status: 404 });
  }) as typeof fetch;
  const handle = createHandler({ env: (name) => env[name], fetch: fakeFetch });
  const send = async (body: unknown) => {
    const response = await handle(
      new Request("https://fn.example", {
        method: "POST",
        headers: { authorization: "Bearer t", apikey: "pk" },
        body: JSON.stringify(body),
      }),
    );
    return { status: response.status, body: await response.json() };
  };
  return { send, writes };
}

describe("members function", () => {
  it("is for every existing or invited account, not for self-registered ones", async () => {
    const base = { id: GUEST, email: "x@example.com", email_confirmed_at: "x" };
    const refused: [any, string][] = [
      [null, "not_signed_in"],
      [{ id: GUEST, email: "x@example.com", created_at: OLD }, "not_signed_in"],
      [{ ...base, created_at: NEW }, "not_allowed"],
      [{ ...base, created_at: NEW, user_metadata: { invited_at: OLD } }, "not_allowed"],
      [base, "not_allowed"],
      // The week after the first account (OLD) ends at 2026-11-08.
      [{ ...base, created_at: "2026-11-08T00:00:00Z" }, "not_allowed"],
    ];
    for (const [caller, expected] of refused) {
      const test = setup(caller);
      expect((await test.send({ action: "remove", id: OTHER })).body.error).toBe(expected);
      expect(test.writes).toHaveLength(0);
    }
    for (const caller of [
      { ...base, created_at: OLD },
      { ...base, created_at: "2026-11-07T23:59:59Z" },
      { ...base, created_at: NEW, invited_at: NEW },
    ]) {
      expect((await setup(caller).send({ action: "list" })).status).toBe(200);
    }
    // Not knowing the first account's date means no, even for an old account.
    const down = setup({ ...base, created_at: OLD }, undefined, true);
    expect((await down.send({ action: "list" })).body.error).toBe("not_allowed");
  });

  it("lists accounts with status and which one is the caller", async () => {
    const { body } = await setup().send({ action: "list" });
    expect(body.members.map((m: any) => [m.name, m.status, m.self])).toEqual([
      ["me", "active", true],
      ["other", "active", false],
      ["Guest", "invited", false],
    ]);
  });

  it("invites with only an email and a name", async () => {
    const test = setup();
    await test.send({ action: "invite", email: " New@Example.com ", name: "New" });
    expect(test.writes).toEqual([
      { method: "POST", path: "invite", body: { email: "new@example.com", data: { name: "New" } } },
    ]);
  });

  it("rejects bad input and explains refusals", async () => {
    const test = setup();
    expect((await test.send({ action: "invite", email: "nope", name: "a" })).body.error).toBe("invalid_email");
    expect((await test.send({ action: "invite", email: "a@b.co", name: " " })).body.error).toBe("invalid_input");
    expect((await test.send({ action: "remove", id: "../invite" })).body.error).toBe("invalid_input");
    expect((await test.send({ action: "role", id: OTHER, role: "admin" })).body.error).toBe("invalid_input");
    expect(test.writes).toHaveLength(0);
    for (const [code, status, expected] of [["email_exists", 422, "email_taken"], ["email_address_not_authorized", 400, "email_not_authorized"], ["over_email_send_rate_limit", 429, "rate_limited"]] as const) {
      const refusing = setup(users[ME], () => Response.json({ error_code: code }, { status }));
      expect((await refusing.send({ action: "invite", email: "a@b.co", name: "a" })).body.error).toBe(expected);
    }
  });

  it("lets members remove each other but never themselves", async () => {
    const test = setup();
    expect((await test.send({ action: "remove", id: ME })).body.error).toBe("protected");
    expect(test.writes).toHaveLength(0);
    await test.send({ action: "resend", id: GUEST });
    await test.send({ action: "remove", id: OTHER });
    expect(test.writes.map((w) => `${w.method} ${w.path}`)).toEqual(["POST invite", `DELETE admin/users/${OTHER}`]);
    expect((await test.send({ action: "resend", id: OTHER })).body.error).toBe("already_active");
  });
});
