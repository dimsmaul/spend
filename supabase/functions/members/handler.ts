// Member management. Uses the service key, which only exists on the server.
// Members are Supabase Auth accounts, and all of them are equal: there are no roles.
// The `profiles` table is deliberately not touched: it is open to the public key, and deleting a
// profile row cascades to that profile's money records.
// Kept free of Deno APIs so it can be tested anywhere.
import { fail, preflight, reply, signedInUser, type Deps } from "../_shared/gate.ts";
import { isMember } from "../_shared/member.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();
    if (request.method !== "POST") return fail(405, "method_not_allowed");

    const caller = await signedInUser(request, deps);
    if (!caller) return fail(401, "not_signed_in");

    if (!(await isMember(deps, caller))) return fail(403, "not_allowed");

    const url = deps.env("SUPABASE_URL");
    const serviceKey = deps.env("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return fail(500, "not_configured");

    const auth = (path: string, method = "GET", body?: unknown) =>
      deps.fetch(`${url}/auth/v1/${path}`, {
        method,
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });

    /** Turns a refusal from Supabase Auth into one of the app's codes. */
    const refused = async (response: Response) => {
      const answer = await response.json().catch(() => null);
      const code = String(answer?.error_code ?? answer?.code ?? "");
      console.error(`Auth ${response.status} ${code}`);
      if (response.status === 429) return fail(429, "rate_limited");
      if (code === "email_exists") return fail(409, "email_taken");
      if (code === "email_address_not_authorized") return fail(400, "email_not_authorized");
      return fail(502, "provider_error");
    };

    const input: any = await request.json().catch(() => null);

    if (input?.action === "list") {
      // ponytail: one page of 200, enough for a household; paginate if it ever fills up.
      const response = await auth("admin/users?per_page=200");
      if (!response.ok) return refused(response);
      const { users } = await response.json();
      return reply(200, {
        members: users.map((user: any) => {
          const email = String(user.email ?? "");
          return {
            id: user.id,
            email,
            name: user.user_metadata?.name ?? email.split("@")[0],
            status: user.email_confirmed_at || user.confirmed_at ? "active" : "invited",
            self: user.id === caller.id,
          };
        }),
      });
    }

    if (input?.action === "invite") {
      const email = String(input.email ?? "").trim().toLowerCase();
      const name = String(input.name ?? "").trim().slice(0, 100);
      if (!EMAIL.test(email)) return fail(400, "invalid_email");
      if (!name) return fail(400, "invalid_input");
      const response = await auth("invite", "POST", { email, data: { name } });
      return response.ok ? reply(200, { ok: true }) : refused(response);
    }

    if (!["resend", "remove"].includes(input?.action)) return fail(400, "invalid_input");
    if (!UUID.test(String(input.id ?? ""))) return fail(400, "invalid_input");
    // Nobody removes themself, so there is always at least one account left.
    if (input.id.toLowerCase() === caller.id.toLowerCase()) return fail(403, "protected");

    const found = await auth(`admin/users/${input.id}`);
    if (found.status === 404) return fail(404, "not_found");
    if (!found.ok) return refused(found);
    const target = await found.json();

    let response: Response;
    if (input.action === "remove") {
      response = await auth(`admin/users/${target.id}`, "DELETE");
    } else {
      if (target.email_confirmed_at || target.confirmed_at) return fail(409, "already_active");
      response = await auth("invite", "POST", { email: target.email, data: target.user_metadata });
    }
    return response.ok ? reply(200, { ok: true }) : refused(response);
  };
}
