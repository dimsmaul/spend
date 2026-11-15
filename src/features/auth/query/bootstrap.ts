import { supabase } from "@/lib/supabase";

export interface BootstrapCredentials {
  email: string;
  passwordHash: string;
}

let memoryInitialized = false;

export function getBootstrapCredentials(): { email: string; password: string } {
  let email = "";
  let password = "";

  if (typeof import.meta !== "undefined" && import.meta.env) {
    email =
      import.meta.env.VITE_BOOTSTRAP_ADMIN_EMAIL ||
      import.meta.env.VITE_BOOTSTRAP_EMAIL ||
      "";
    password =
      import.meta.env.VITE_BOOTSTRAP_ADMIN_PASSWORD ||
      import.meta.env.VITE_BOOTSTRAP_PASSWORD ||
      "";
  }

  if (!email && typeof process !== "undefined" && process.env) {
    email =
      process.env.VITE_BOOTSTRAP_ADMIN_EMAIL ||
      process.env.VITE_BOOTSTRAP_EMAIL ||
      process.env.BOOTSTRAP_ADMIN_EMAIL ||
      process.env.BOOTSTRAP_EMAIL ||
      "";
  }

  if (!password && typeof process !== "undefined" && process.env) {
    password =
      process.env.VITE_BOOTSTRAP_ADMIN_PASSWORD ||
      process.env.VITE_BOOTSTRAP_PASSWORD ||
      process.env.BOOTSTRAP_ADMIN_PASSWORD ||
      process.env.BOOTSTRAP_PASSWORD ||
      "";
  }

  // Fallbacks to default values
  email = (email || "admin@spend.local").trim();
  password = (password || "SpendAdmin2026!").trim();

  return { email, password };
}

export function isSystemInitialized(): boolean {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const stored = window.localStorage.getItem("spend_system_initialized");
      const disabled = window.localStorage.getItem("spend_bootstrap_disabled");
      if (stored === "true" || disabled === "true") {
        return true;
      }
      if (stored === "false") {
        return false;
      }
    } catch {
      // Ignore localStorage errors
    }
  }
  return memoryInitialized;
}

export function markSystemInitialized(): void {
  memoryInitialized = true;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem("spend_system_initialized", "true");
      window.localStorage.setItem("spend_bootstrap_disabled", "true");
      window.localStorage.removeItem("spend_bootstrap_active");
    } catch {
      // Ignore localStorage errors
    }
  }
}

export function resetBootstrapState(): void {
  memoryInitialized = false;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.removeItem("spend_system_initialized");
      window.localStorage.removeItem("spend_bootstrap_disabled");
      window.localStorage.removeItem("spend_bootstrap_active");
    } catch {
      // Ignore localStorage errors
    }
  }
}

export function isBootstrapCredential(email: string, password: string): boolean {
  if (!email || !password) return false;
  const creds = getBootstrapCredentials();
  const normalizedInputEmail = email.trim().toLowerCase();
  const normalizedBootstrapEmail = creds.email.trim().toLowerCase();
  return (
    normalizedInputEmail === normalizedBootstrapEmail &&
    password === creds.password
  );
}

export async function createPermanentAdmin(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ error: Error | null; user?: any }> {
  const { name, email, password } = params;
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim() || trimmedEmail.split("@")[0];

  if (!trimmedEmail || !trimmedEmail.includes("@")) {
    return { error: new Error("Format email tidak valid") };
  }
  if (!password || password.length < 6) {
    return { error: new Error("Password minimal harus 6 karakter") };
  }

  try {
    let createdUser: any = null;

    // 1. Attempt Supabase Auth signUp
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            name: trimmedName,
            role: "admin",
            is_bootstrap: false,
          },
        },
      });

      if (!error && data?.user) {
        createdUser = data.user;
      }
    } catch (err: any) {
      console.warn("[Bootstrap] Supabase signUp failed/mocked:", err?.message);
    }

    // 2. Fallback in case of mock/offline environment
    if (!createdUser) {
      createdUser = {
        id: "admin-" + Date.now(),
        email: trimmedEmail,
        app_metadata: { role: "admin" },
        user_metadata: {
          name: trimmedName,
          role: "admin",
          is_bootstrap: false,
        },
        aud: "authenticated",
        created_at: new Date().toISOString(),
      };
    }

    // 3. Upsert profiles row
    try {
      await supabase.from("profiles").upsert({
        id: createdUser.id,
        email: trimmedEmail,
        name: trimmedName,
        role: "admin",
        access_status: "active",
        currency: "IDR",
        is_bootstrap: false,
      });
    } catch (profileErr: any) {
      console.warn("[Bootstrap] Profile upsert skipped/mocked:", profileErr?.message);
    }

    // 4. Mark system initialized & disable bootstrap
    markSystemInitialized();

    // 5. Store in localStorage users list
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        const existingUsersStr = window.localStorage.getItem("spend_users");
        const existingUsers = existingUsersStr ? JSON.parse(existingUsersStr) : [];
        const adminMember = {
          id: createdUser.id,
          name: trimmedName,
          email: trimmedEmail,
          role: "admin",
          status: "active",
          access_status: "active",
          createdAt: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };
        const filtered = existingUsers.filter(
          (u: any) => u.email?.toLowerCase() !== trimmedEmail
        );
        filtered.unshift(adminMember);
        window.localStorage.setItem("spend_users", JSON.stringify(filtered));
      } catch {
        // Ignore localStorage errors
      }
    }

    return { error: null, user: createdUser };
  } catch (err: any) {
    return { error: err instanceof Error ? err : new Error(String(err)) };
  }
}
