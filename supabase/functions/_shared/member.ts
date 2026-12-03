// Who counts as a member of this app.
import { service } from "./bot/db.ts";
import type { Deps, SignedInUser } from "./gate.ts";

/** Self-registered accounts are trusted for this long after the first account (the admin). */
export const TRUST_WINDOW_MS = 7 * 86_400_000;

/**
 * A member was invited (`invited_at` is written by the server only), or registered within a week
 * of the project's first account. Read from Supabase Auth with the service key, never from the
 * `profiles` table, which the public key can rewrite. Anything that cannot be read means no.
 */
export async function isMember(deps: Deps, user: SignedInUser): Promise<boolean> {
  if (user.invited_at) return true;
  try {
    // ponytail: first page only, enough for a household; page through if it ever passes 200.
    const response = await service(deps).request("/auth/v1/admin/users?per_page=200", { method: "GET" });
    if (!response.ok) return false;
    const { users } = await response.json();
    const first = Math.min(
      ...(Array.isArray(users) ? users : []).map((u: any) => Date.parse(u?.created_at)).filter(Number.isFinite),
    );
    // An empty list gives Infinity, which would trust everyone.
    if (!Number.isFinite(first)) return false;
    return Date.parse(user.created_at ?? "") < first + TRUST_WINDOW_MS;
  } catch {
    return false;
  }
}
