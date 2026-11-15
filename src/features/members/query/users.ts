import { supabase } from "@/lib/supabase";
import type { AuthorizedUser, UserRole, AccessStatus } from "@/types";

export type { AuthorizedUser, UserRole, AccessStatus };

const STORAGE_KEY = "spend_authorized_users";
const LEGACY_STORAGE_KEY = "spend_users";

export const INITIAL_DEFAULT_USERS: AuthorizedUser[] = [
  {
    id: "usr-1",
    name: "Dimas Maulana",
    email: "dimas@spend.local",
    role: "admin",
    status: "active",
    createdAt: "2026-11-01T10:00:00.000Z",
  },
  {
    id: "usr-2",
    name: "Siti Rahma",
    email: "siti@spend.local",
    role: "member",
    status: "active",
    createdAt: "2026-11-02T12:00:00.000Z",
  },
  {
    id: "usr-3",
    name: "Budi Santoso",
    email: "budi@spend.local",
    role: "member",
    status: "invited",
    invitedAt: "2026-11-08T09:00:00.000Z",
    createdAt: "2026-11-08T09:00:00.000Z",
  },
];

let memoryUsers: AuthorizedUser[] | null = null;

function loadLocalUsers(): AuthorizedUser[] {
  if (typeof window === "undefined" || !window.localStorage) {
    return memoryUsers || [...INITIAL_DEFAULT_USERS];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const parsedLegacy = JSON.parse(legacyRaw);
      if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
        const migrated: AuthorizedUser[] = parsedLegacy.map((u: any) => ({
          id: u.id || `usr-${Date.now()}`,
          name: u.name || u.email?.split("@")[0] || "Pengguna",
          email: u.email,
          role: u.role === "admin" ? "admin" : "member",
          status: (u.status || u.access_status || "active") as AccessStatus,
          invitedAt: u.invitedAt || u.invited_at,
          createdAt: u.createdAt || u.created_at || new Date().toISOString(),
        }));
        saveLocalUsers(migrated);
        return migrated;
      }
    }
  } catch {
    // Ignore JSON parse errors
  }

  return memoryUsers || [...INITIAL_DEFAULT_USERS];
}

function saveLocalUsers(users: AuthorizedUser[]): void {
  memoryUsers = [...users];
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
      // Keep legacy spend_users synchronized for backwards compatibility
      window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(users));
    } catch {
      // Ignore localStorage errors
    }
  }
}

export function resetUsersStore(initialUsers?: AuthorizedUser[]): void {
  memoryUsers = initialUsers ? [...initialUsers] : null;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      if (initialUsers) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initialUsers));
        window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(initialUsers));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    } catch {
      // Ignore localStorage errors
    }
  }
}

/**
 * Returns all authorized users with their role, access status, and dates.
 * Connects to Supabase profiles/users with a resilient fallback store for offline and test environments.
 */
export async function getAuthorizedUsers(): Promise<AuthorizedUser[]> {
  const localList = loadLocalUsers();

  if (process.env.NODE_ENV === "test" || memoryUsers !== null) {
    return localList;
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, name, email, role, access_status, invited_at, created_at");

    if (!error && Array.isArray(data) && data.length > 0) {
      const mergedMap = new Map<string, AuthorizedUser>();

      // 1. Add local users first
      for (const u of localList) {
        if (u.email) {
          mergedMap.set(u.email.toLowerCase(), u);
        }
      }

      // 2. Merge from Supabase profiles
      for (const p of data) {
        if (!p.email) continue;
        const key = p.email.toLowerCase();
        const existing = mergedMap.get(key);

        const normalizedRole: UserRole = p.role === "admin" ? "admin" : "member";
        const normalizedStatus: AccessStatus =
          p.access_status === "invited"
            ? "invited"
            : p.access_status === "disabled"
            ? "disabled"
            : "active";

        mergedMap.set(key, {
          id: p.id || existing?.id || `usr-${Date.now()}`,
          name: p.name || existing?.name || p.email.split("@")[0],
          email: p.email,
          role: normalizedRole,
          status: normalizedStatus,
          invitedAt: p.invited_at || existing?.invitedAt,
          createdAt: p.created_at || existing?.createdAt || new Date().toISOString(),
        });
      }

      const mergedList = Array.from(mergedMap.values());
      saveLocalUsers(mergedList);
      return mergedList;
    }
  } catch (err: any) {
    console.warn("[Users API] Supabase fetch fallback to local store:", err?.message);
  }

  return localList;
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

/**
 * Invites a new user by email with a designated role.
 * Validates email, triggers Supabase Auth inviteUserByEmail, and stores with status: "invited".
 */
export async function inviteUser(
  email: string,
  role: UserRole = "member"
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  const trimmed = (email || "").trim();
  if (!trimmed) {
    return { error: new Error("Email wajib diisi") };
  }

  if (
    trimmed.includes("\0") ||
    /[<>"';\x00-\x1F\x7F]/.test(trimmed) ||
    !EMAIL_REGEX.test(trimmed)
  ) {
    return { error: new Error("Format email tidak valid") };
  }

  const normalizedEmail = trimmed.toLowerCase();
  const currentUsers = await getAuthorizedUsers();

  const existingUser = currentUsers.find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );

  if (existingUser) {
    if (existingUser.status === "active") {
      return {
        error: new Error("Pengguna dengan email ini sudah terdaftar dan aktif"),
      };
    }
    if (existingUser.status === "invited") {
      return {
        error: new Error(
          "Undangan untuk email ini sudah dikirim dan sedang menunggu konfirmasi"
        ),
      };
    }
  }

  let supabaseUserId: string | null = null;
  const redirectTo =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}/auth/callback`
      : "http://localhost:5173/auth/callback";

  try {
    if (supabase.auth?.admin?.inviteUserByEmail) {
      const { data, error } = await supabase.auth.admin.inviteUserByEmail(
        normalizedEmail,
        {
          redirectTo,
          data: {
            name: normalizedEmail.split("@")[0],
            role,
          },
        }
      );

      if (!error && data?.user?.id) {
        supabaseUserId = data.user.id;
      }
    }
  } catch (err: any) {
    console.warn("[Users API] Supabase inviteUserByEmail bypassed/fallback:", err?.message);
  }

  const now = new Date().toISOString();
  const newUser: AuthorizedUser = {
    id:
      supabaseUserId ||
      `usr-inv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    name: normalizedEmail.split("@")[0],
    email: normalizedEmail,
    role,
    status: "invited",
    invitedAt: now,
    createdAt: now,
  };

  try {
    await supabase.from("profiles").upsert({
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      access_status: "invited",
      invited_at: newUser.invitedAt,
    });
  } catch {
    // Ignore profile upsert error in offline/test mode
  }

  const updatedUsers = [
    newUser,
    ...currentUsers.filter((u) => u.email.toLowerCase() !== normalizedEmail),
  ];
  saveLocalUsers(updatedUsers);

  return { error: null, user: newUser };
}

/**
 * Transitions an invited user to active status upon accepting invitation.
 */
export async function acceptInvitation(
  tokenOrEmail: string
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  if (!tokenOrEmail) {
    return { error: new Error("Token atau email tidak boleh kosong") };
  }

  const normalized = tokenOrEmail.trim().toLowerCase();
  const currentUsers = await getAuthorizedUsers();

  const targetIndex = currentUsers.findIndex(
    (u) =>
      u.email.toLowerCase() === normalized ||
      u.id.toLowerCase() === normalized
  );

  if (targetIndex < 0) {
    return { error: new Error("Undangan tidak ditemukan atau token tidak valid") };
  }

  const targetUser = currentUsers[targetIndex];
  if (targetUser.status !== "invited") {
    return { error: new Error("Undangan tidak ditemukan atau token tidak valid") };
  }

  const updatedUser: AuthorizedUser = {
    ...targetUser,
    status: "active",
  };
  currentUsers[targetIndex] = updatedUser;

  try {
    await supabase
      .from("profiles")
      .update({ access_status: "active" })
      .eq("email", updatedUser.email);
  } catch {
    // Ignore offline update error
  }

  saveLocalUsers(currentUsers);
  return { error: null, user: updatedUser };
}

/**
 * Removes or disables an authorized user.
 */
export async function removeUser(
  userIdOrEmail: string
): Promise<{ error: Error | null }> {
  const trimmed = (userIdOrEmail || "").trim();
  if (!trimmed || !/^[a-zA-Z0-9@._-]+$/.test(trimmed)) {
    return { error: new Error("ID atau email tidak valid") };
  }

  const normalized = trimmed.toLowerCase();
  const currentUsers = await getAuthorizedUsers();

  // The last active admin can never be removed.
  const target = currentUsers.find(
    (u) => u.id.toLowerCase() === normalized || u.email.toLowerCase() === normalized
  );
  if (target?.role === "admin" && target.status === "active") {
    const otherActiveAdmins = currentUsers.filter(
      (u) => u !== target && u.role === "admin" && u.status === "active"
    );
    if (otherActiveAdmins.length === 0) return { error: new Error("members.errors.lastAdminDelete") };
  }

  const filtered = currentUsers.filter(
    (u) =>
      u.id.toLowerCase() !== normalized &&
      u.email.toLowerCase() !== normalized
  );

  try {
    await supabase
      .from("profiles")
      .delete()
      .or(`id.eq.${trimmed},email.eq.${normalized}`);
  } catch {
    // Ignore offline deletion errors
  }

  saveLocalUsers(filtered);
  return { error: null };
}

/**
 * Revokes an invited user's pending access.
 */
export async function revokeInvitation(
  userIdOrEmail: string
): Promise<{ error: Error | null }> {
  return removeUser(userIdOrEmail);
}

/**
 * Edits a user's name, email, role and access status. The email must be valid and unique.
 * Errors carry i18n keys. Rules: an invited user's status cannot be edited, and the last
 * active admin can be neither demoted nor disabled.
 * Note: this updates the member list (profiles); the Supabase Auth login email is not touched.
 */
export async function updateUser(
  userIdOrEmail: string,
  changes: { name: string; email: string; role: UserRole; status: AccessStatus }
): Promise<{ error: Error | null; user?: AuthorizedUser }> {
  const normalized = (userIdOrEmail || "").trim().toLowerCase();
  const name = (changes.name || "").trim();
  if (!name) return { error: new Error("members.errors.nameRequired") };

  const newEmail = (changes.email || "").trim().toLowerCase();
  if (!newEmail) return { error: new Error("members.emailRequired") };
  if (!isValidEmail(newEmail)) return { error: new Error("members.emailInvalid") };

  const currentUsers = await getAuthorizedUsers();
  const index = currentUsers.findIndex(
    (u) => u.id.toLowerCase() === normalized || u.email.toLowerCase() === normalized
  );
  if (index < 0) return { error: new Error("members.errors.userNotFound") };
  if (currentUsers.some((u, i) => i !== index && u.email.toLowerCase() === newEmail)) {
    return { error: new Error("members.errors.emailTaken") };
  }

  const target = currentUsers[index];
  if (target.status === "invited" && changes.status !== "invited") {
    return { error: new Error("members.errors.invitedStatusLocked") };
  }

  const wasActiveAdmin = target.role === "admin" && target.status === "active";
  const staysActiveAdmin = changes.role === "admin" && changes.status === "active";
  if (wasActiveAdmin && !staysActiveAdmin) {
    const otherActiveAdmins = currentUsers.filter(
      (u, i) => i !== index && u.role === "admin" && u.status === "active"
    );
    if (otherActiveAdmins.length === 0) return { error: new Error("members.errors.lastAdmin") };
  }

  const updated: AuthorizedUser = { ...target, name, email: newEmail, role: changes.role, status: changes.status };
  currentUsers[index] = updated;

  try {
    // matched on the OLD email: this is the profile row being renamed
    await supabase
      .from("profiles")
      .update({ name, email: newEmail, role: changes.role, access_status: changes.status })
      .eq("email", target.email);
  } catch {
    // Ignore offline update error
  }

  saveLocalUsers(currentUsers);
  return { error: null, user: updated };
}
