// A stand-in for the `members` Edge Function: list / invite / resend / remove over an in-memory
// list, answering errors the way the real function does ({ error: code } with a status).
// Install it per test (setup.ts restores every spy after each test).
import { spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import type { AuthorizedUser } from "@/types";

interface FakeMember {
  id: string;
  email: string;
  name: string;
  status: "active" | "invited";
}

const refuse = (status: number, code: string) => ({
  data: null,
  error: { message: code, context: new Response(JSON.stringify({ error: code }), { status }) },
});

let counter = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

/**
 * Seeds the fake with these members (dates are dropped: the server sends none; roles go to the
 * local overlay) and
 * routes `supabase.functions.invoke("members")` to it. `self` is the signed-in account's email.
 */
export function seedMembers(users: Partial<AuthorizedUser>[] = [], self?: string) {
  // roles live only in this browser's overlay (see users.ts), so that is where a seeded role goes
  const overlay = Object.fromEntries(
    users.filter((u) => u.role).map((u) => [String(u.email).toLowerCase(), { role: u.role }])
  );
  window.localStorage.setItem("spend_member_overlay", JSON.stringify(overlay));
  const members: FakeMember[] = users.map((u) => ({
    id: u.id ?? uuid(),
    email: String(u.email).toLowerCase(),
    name: u.name ?? String(u.email).split("@")[0],
    status: u.status === "invited" ? "invited" : "active",
  }));
  const calls: any[] = [];
  let failNext: { status: number; code: string } | null = null;

  // `supabase.functions` builds a new client on every read, so the spy goes on its prototype.
  const invoke = spyOn(Object.getPrototypeOf(supabase.functions), "invoke").mockImplementation(
    (async (name: string, options: { body: any }) => {
      if (name !== "members") return refuse(404, "not_found");
      const body = options.body;
      calls.push(body);
      if (failNext) {
        const { status, code } = failNext;
        failNext = null;
        return refuse(status, code);
      }
      switch (body?.action) {
        case "list":
          return { data: { members: members.map((m) => ({ ...m, self: m.email === self })) }, error: null };
        case "invite": {
          if (members.some((m) => m.email === body.email)) return refuse(409, "email_taken");
          members.push({ id: uuid(), email: body.email, name: body.name, status: "invited" });
          return { data: { ok: true }, error: null };
        }
        case "resend":
        case "remove": {
          const target = members.find((m) => m.id === body.id);
          if (!target) return refuse(404, "not_found");
          if (target.email === self) return refuse(403, "protected");
          if (body.action === "resend") {
            return target.status === "active" ? refuse(409, "already_active") : { data: { ok: true }, error: null };
          }
          members.splice(members.indexOf(target), 1);
          return { data: { ok: true }, error: null };
        }
        default:
          return refuse(400, "invalid_input");
      }
    }) as any
  );

  return {
    members,
    calls,
    invoke,
    /** Marks an invited member as having opened their link. */
    confirm: (email: string) => {
      const m = members.find((x) => x.email === email.toLowerCase());
      if (m) m.status = "active";
    },
    /** The next call is refused with this status and code. */
    failNext: (status: number, code: string) => {
      failNext = { status, code };
    },
  };
}
