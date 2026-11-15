import { create } from "zustand";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { queryClient } from "@/lib/queryClient";
import { isBootstrapCredential, isSystemInitialized } from "@/features/auth/query/bootstrap";
import {
  resetPasswordForEmail as apiResetPasswordForEmail,
  updatePassword as apiUpdatePassword,
  getOfflinePassword,
} from "@/features/auth/query/auth";

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isBootstrap?: boolean;
  signIn: (
    email: string,
    password: string
  ) => Promise<{ error: Error | null; isBootstrap?: boolean }>;
  signUp: (
    email: string,
    password: string,
    name?: string,
    options?: { allowPublicRegistration?: boolean }
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPasswordForEmail?: (
    email: string,
    options?: { redirectTo?: string }
  ) => Promise<{ error: Error | null; data?: any }>;
  updatePassword?: (
    newPassword: string,
    options?: { email?: string }
  ) => Promise<{ error: Error | null; data?: any }>;
}

type AuthState = AuthContextType;

const actions = {
  signIn: async (email: string, password: string) => {
    const { setUser, setSession } = authApi();
    try {
      // 1. Check for bootstrap credentials from environment
      if (isBootstrapCredential(email, password)) {
        if (isSystemInitialized()) {
          return {
            error: new Error(
              "Kredensial bootstrap sudah dinonaktifkan karena akun admin permanen sudah dibuat. Silakan login dengan akun admin Anda."
            ),
            isBootstrap: false,
          };
        }

        // System is uninitialized: establish temporary bootstrap session
        const bootstrapUser: User = {
          id: "bootstrap-admin-session",
          app_metadata: { role: "bootstrap_admin" },
          user_metadata: {
            name: "Bootstrap Administrator",
            is_bootstrap: true,
          },
          aud: "authenticated",
          created_at: new Date().toISOString(),
          email: email.trim().toLowerCase(),
        } as User;

        setUser(bootstrapUser);
        return { error: null, isBootstrap: true };
      }

      // 2. Regular Supabase auth login
      let authData: any = null;
      let authError: any = null;
      try {
        const res = await supabase.auth.signInWithPassword({ email, password });
        authData = res.data;
        authError = res.error;
      } catch (e: any) {
        authError = e;
      }

      if (!authError && authData?.session) {
        setSession(authData.session);
        setUser(authData.user);
        return { error: null, isBootstrap: false };
      }

      // 3. Fallback to offline password store if available
      const offlinePass = getOfflinePassword(email);
      if (offlinePass) {
        if (offlinePass === password) {
          const offlineUser: User = {
            id: `usr-offline-${email.replace(/[^a-zA-Z0-9]/g, "_")}`,
            email: email.trim().toLowerCase(),
            aud: "authenticated",
            created_at: new Date().toISOString(),
            app_metadata: { provider: "email" },
            user_metadata: { name: email.split("@")[0] },
          } as User;

          const offlineSession: Session = {
            access_token: `offline_token_${Date.now()}`,
            token_type: "bearer",
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            refresh_token: `offline_refresh_${Date.now()}`,
            user: offlineUser,
          };

          setSession(offlineSession);
          setUser(offlineUser);
          return { error: null, isBootstrap: false };
        } else {
          return { error: new Error("Password salah"), isBootstrap: false };
        }
      }

      return { error: authError ? new Error(authError.message || String(authError)) : null, isBootstrap: false };
    } catch (err: any) {
      return { error: err instanceof Error ? err : new Error(String(err)), isBootstrap: false };
    }
  },

  signUp: async (
    email: string,
    password: string,
    name?: string,
    options?: { allowPublicRegistration?: boolean }
  ) => {
    // Guard: Public self-registration is blocked
    if (!options?.allowPublicRegistration) {
      return {
        error: new Error(
          "Pendaftaran publik dinonaktifkan. Pengguna baru hanya dapat didaftarkan melalui undangan admin."
        ),
      };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name || email.split("@")[0],
          },
        },
      });

      if (error) return { error: new Error(error.message) };

      // Ensure profile entry exists
      if (data.user) {
        try {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            email: data.user.email,
            name: name || email.split("@")[0],
            currency: "IDR",
          });
        } catch {
          // Ignore if trigger handled it
        }
      }

      return { error: null };
    } catch (err: any) {
      return { error: err instanceof Error ? err : new Error(String(err)) };
    }
  },

  signOut: async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error("[Auth] Sign out error:", err);
    } finally {
      useAuthStore.setState({ user: null, session: null });
      queryClient.clear();
    }
  },

  resetPasswordForEmail: async (email: string, options?: { redirectTo?: string }) => {
    return apiResetPasswordForEmail(email, options);
  },

  updatePassword: async (
    newPassword: string,
    options?: { email?: string }
  ): Promise<{ error: Error | null; data?: any }> => {
    return apiUpdatePassword(newPassword, {
      email: options?.email || useAuthStore.getState().user?.email,
    });
  },
};

export const useAuthStore = create<AuthState>(() => ({
  user: null,
  session: null,
  isLoading: true,
  ...actions,
}));

function authApi() {
  return {
    setUser: (user: User | null) => useAuthStore.setState({ user }),
    setSession: (session: Session | null) => useAuthStore.setState({ session }),
  };
}

/** Pristine state, used by tests to reset the global store between cases. */
export const initialAuthState: AuthState = useAuthStore.getState();

/**
 * Loads the current session and keeps the store in sync with Supabase auth events.
 * Returns an unsubscribe function. Called once by <AuthProvider>.
 */
export function initAuth(): () => void {
  let isMounted = true;
  const set = useAuthStore.setState;

  // 1. Initial session check
  supabase.auth
    .getSession()
    .then(({ data: { session } }) => {
      if (!isMounted) return;
      set({ session, user: session?.user ?? null, isLoading: false });
    })
    .catch((err) => {
      if (!isMounted) return;
      console.error("[Auth] Session initialization error:", err);
      set({ session: null, user: null, isLoading: false });
    });

  // 2. Listen to auth state changes
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    if (!isMounted) return;
    set({ session, user: session?.user ?? null, isLoading: false });

    if (event === "SIGNED_OUT" || !session) {
      queryClient.clear();
    }
  });

  return () => {
    isMounted = false;
    subscription.unsubscribe();
  };
}

/** Thin selector keeping the old `useAuth()` shape (adds derived `isBootstrap`). */
export function useAuth(): AuthContextType {
  const state = useAuthStore();
  return { ...state, isBootstrap: state.isBootstrap ?? Boolean(state.user?.user_metadata?.is_bootstrap) };
}
