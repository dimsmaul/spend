// Members are Supabase Auth accounts, managed through the `members` Edge Function (it holds the
// service key, which the browser never has). Same calls as the mobile app. A failure is a
// `members.errors.<code>` translation key.
// The `profiles` table is deliberately not touched: the public key can rewrite it, and deleting a
// profile row cascades to that profile's money records.
import { supabase } from "@/lib/supabase";
import type { AuthorizedUser, UserRole, AccessStatus } from "@/types";

export type { AuthorizedUser, UserRole, AccessStatus };

/** Server error codes that have their own wording. */
const KNOWN = [
  "not_signed_in",
  "not_allowed",
  "not_configured",
  "rate_limited",
  "invalid_email",
  "invalid_input",
  "email_taken",
  "email_not_authorized",
  "not_found",
  "protected",
  "already_active",
];

type Action =
  | { action: "list" }
  | { action: "invite"; email: string; name: string }
  | { action: "resend" | "remove"; id: string };

async function call(body: Action) {
  const { data, error } = await supabase.functions.invoke("members", { body });
  if (error) {
    const response = (error as { context?: Response }).context;
    const answer = await response?.json?.().catch(() => null);
    if (KNOWN.includes(answer?.error)) throw new Error(`members.errors.${answer.error}`);
    // A function that is not deployed yet answers 404, with none of our codes.
    throw new Error(`members.errors.${response?.status === 404 ? "not_deployed" : "failed"}`);
  }
  return data;
}

const asError = (err: unknown) => (err instanceof Error ? err : new Error("members.errors.failed"));

// ponytail: the server has no roles and no rename, so the name and role picked in this browser are
// kept here and laid over the server's list. They are labels only: every member can do everything.
// Move them server-side if roles ever have to mean something.
const OVERLAY_KEY = "spend_member_overlay";
type Overlay = Record<string, { name?: string; role?: UserRole }>;

function readOverlay(): Overlay {
  try {
    return JSON.parse(window.localStorage.getItem(OVERLAY_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function writeOverlay(email: string, entry: { name?: string; role?: UserRole }) {
  try {
    const overlay = readOverlay();
    overlay[email.toLowerCase()] = { ...overlay[email.toLowerCase()], ...entry };
    window.localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlay));
  } catch {
    // no storage: the labels just are not remembered
  }
}

/** All members, as the server lists them. */
export async function getAuthorizedUsers(): Promise<AuthorizedUser[]> {
  const data = await call({ action: "list" });
  if (!Array.isArray(data?.members)) throw new Error("members.errors.failed");
  const overlay = readOverlay();
  return data.members.map((m: { id: string; email: string; name: string; status: string }) => {
    const local = overlay[m.email.toLowerCase()] ?? {};
    return {
      id: m.id,
      email: m.email,
      name: local.name || m.name,
      role: local.role ?? "member",
      status: m.status === "active" ? "active" : "invited",
      // the server sends no dates; "" shows as "-"
      createdAt: "",
    };
  });
}

export const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function isValidEmail(email: string): boolean {
  const trimmed = (email || "").trim();
  if (!trimmed) return false;
  if (trimmed.includes("\0") || /[<>"';\x00-\x1F\x7F]/.test(trimmed)) {
    return false;
  }
  return EMAIL_REGEX.test(trimmed);
}

/** Emails an invitation. The server refuses an address that already has an account (`email_taken`). */
export async function inviteUser(
  email: string,
  role: UserRole = "member",
  name?: string
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  const trimmed = (email || "").trim();
  if (!trimmed) return { error: new Error("members.emailRequired") };
  if (!isValidEmail(trimmed)) return { error: new Error("members.emailInvalid") };

  const normalizedEmail = trimmed.toLowerCase();
  const displayName = name?.trim().slice(0, 100) || normalizedEmail.split("@")[0];
  try {
    await call({ action: "invite", email: normalizedEmail, name: displayName });
  } catch (err) {
    return { error: asError(err) };
  }
  writeOverlay(normalizedEmail, { role });
  return { error: null };
}

/**
 * Called once an invitee is signed in from their invite link. Supabase marks the account confirmed
 * when the link is verified, which is what makes the server list them as active, so there is
 * nothing left to do here.
 */
export async function acceptInvitation(
  _tokenOrEmail: string
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  return { error: null };
}

/** The server acts on account ids; an email is looked up in the list first. */
async function resolveId(userIdOrEmail: string): Promise<string> {
  const key = (userIdOrEmail || "").trim().toLowerCase();
  const users = await getAuthorizedUsers();
  const found = users.find((u) => u.id.toLowerCase() === key || u.email.toLowerCase() === key);
  if (!found) throw new Error("members.errors.not_found");
  return found.id;
}

/** Deletes the member's account. Nobody can remove themself (`protected`). */
export async function removeUser(userIdOrEmail: string): Promise<{ error: Error | null }> {
  try {
    await call({ action: "remove", id: await resolveId(userIdOrEmail) });
    return { error: null };
  } catch (err) {
    return { error: asError(err) };
  }
}

/** Withdraws a pending invitation: the unconfirmed account is deleted. */
export async function revokeInvitation(userIdOrEmail: string): Promise<{ error: Error | null }> {
  return removeUser(userIdOrEmail);
}

/** Sends the invitation email again (`already_active` once it was accepted). */
export async function resendInvitation(userIdOrEmail: string): Promise<{ error: Error | null }> {
  try {
    await call({ action: "resend", id: await resolveId(userIdOrEmail) });
    return { error: null };
  } catch (err) {
    return { error: asError(err) };
  }
}

/**
 * Changes the name and role shown for a member. They are kept in this browser only (see above).
 * The server cannot change a login email or switch access off, so those are refused.
 */
export async function updateUser(
  userIdOrEmail: string,
  changes: { name: string; email: string; role: UserRole; status: AccessStatus }
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  const name = (changes.name || "").trim();
  if (!name) return { error: new Error("members.errors.nameRequired") };

  let target: AuthorizedUser | undefined;
  try {
    const key = (userIdOrEmail || "").trim().toLowerCase();
    target = (await getAuthorizedUsers()).find(
      (u) => u.id.toLowerCase() === key || u.email.toLowerCase() === key
    );
  } catch (err) {
    return { error: asError(err) };
  }
  if (!target) return { error: new Error("members.errors.userNotFound") };
  if ((changes.email || "").trim().toLowerCase() !== target.email.toLowerCase()) {
    return { error: new Error("members.errors.emailLocked") };
  }
  if (changes.status !== target.status) return { error: new Error("members.errors.statusLocked") };

  writeOverlay(target.email, { name, role: changes.role });
  return { error: null, user: { ...target, name, role: changes.role } };
}
