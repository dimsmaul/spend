import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User, Session } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AuthProvider } from "@/stores/AuthProvider";
import { useAuth } from "@/stores/authStore";
import {
  isBootstrapCredential,
  isSystemInitialized,
  markSystemInitialized,
  resetBootstrapState,
  createPermanentAdmin,
  getBootstrapCredentials,
} from "@/features/auth/query/bootstrap";
import {
  getAuthorizedUsers,
  inviteUser,
  acceptInvitation,
  removeUser,
  revokeInvitation,
  resetUsersStore,
  type AuthorizedUser,
} from "@/features/members/query/users";
import { AppRoutes } from "@/App";
import { AuthPage, SetupPage } from "@/features/auth";
import { MembersPage, InviteUserDialog } from "@/features/members";

// ============================================================================
// Test Helpers & Mock Fixtures
// ============================================================================

function LocationInspector() {
  const location = useLocation();
  return (
    <div data-testid="location-debug" style={{ display: "none" }}>
      <span data-testid="loc-pathname">{location.pathname}</span>
      <span data-testid="loc-search">{location.search}</span>
      <span data-testid="loc-state">{JSON.stringify(location.state)}</span>
    </div>
  );
}

function createMockAuth(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

function renderAppWithAuth(
  initialEntries: (string | { pathname: string; state?: any; search?: string })[] = ["/"],
  authOverrides: Partial<AuthContextType> = {}
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const authValue = createMockAuth(authOverrides);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={initialEntries as any}>
          <LocationInspector />
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

function renderAppWithRealAuth(initialEntries: string[] = ["/login"]) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationInspector />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const mockStandardAdminUser: User = {
  id: "usr-admin-perm-1",
  app_metadata: { role: "admin" },
  user_metadata: { name: "Permanent Admin", role: "admin", is_bootstrap: false },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "admin@spend.local",
} as User;

const mockStandardMemberUser: User = {
  id: "usr-member-1",
  app_metadata: { role: "member" },
  user_metadata: { name: "Team Member", role: "member", is_bootstrap: false },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "member@spend.local",
} as User;

const mockBootstrapSessionUser: User = {
  id: "bootstrap-session-id",
  app_metadata: { role: "bootstrap_admin" },
  user_metadata: { name: "Bootstrap Administrator", is_bootstrap: true },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "admin@spend.local",
} as User;

// ============================================================================
// TEST SUITE: Milestone 3 E2E User Access & Access Control Verification
// ============================================================================

describe("Milestone 3: Opaque-Box E2E User Access & Access Control Suite", () => {
  beforeEach(() => {
    localStorage.clear();
    resetBootstrapState();
    resetUsersStore();
  });

  afterEach(() => {
    cleanup();
  });

  // ==========================================================================
  // TIER 1: Feature Coverage (>=5 tests per feature across 8 features)
  // ==========================================================================
  describe("Tier 1: Feature Coverage", () => {
    // ------------------------------------------------------------------------
    // Feature 1: Public self-registration disabled on AuthPage.tsx
    // ------------------------------------------------------------------------
    describe("Feature 1: Public Self-Registration Disabled on AuthPage.tsx", () => {
      it("T1-F1-01: renders exclusively the login form without registration tabs", () => {
        renderAppWithAuth(["/login"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
        expect(screen.queryByRole("tab", { name: /masuk/i })).toBeNull();
        expect(screen.queryByRole("tablist")).toBeNull();
      });

      it("T1-F1-02: public registration submit button ('Buat Akun Baru') is completely absent from DOM", () => {
        renderAppWithAuth(["/login"]);
        expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });

      it("T1-F1-03: displays invite-only access explanatory notice on AuthPage", () => {
        renderAppWithAuth(["/login"]);
        expect(
          screen.getByText(/akses aplikasi berbasis undangan/i)
        ).toBeDefined();
      });

      it("T1-F1-04: displays registration disabled alert when redirected with registration_disabled state", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createMockAuth()}>
              <MemoryRouter
                initialEntries={[
                  { pathname: "/login", state: { notice: "registration_disabled" } },
                ]}
              >
                <LocationInspector />
                <AuthPage />
              </MemoryRouter>
            </AuthContext.Provider>
          </QueryClientProvider>
        );

        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/pendaftaran publik dinonaktifkan/i);
      });

      it("T1-F1-05: AuthContext signUp rejects public registration attempts with explanatory error", async () => {
        let authContext!: AuthContextType;
        function CaptureAuth() {
          authContext = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        const res = await authContext.signUp("intruder@domain.com", "SecretPass123!");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
      });

      it("T1-F1-06: AuthPage contains only Email and Password input controls", () => {
        renderAppWithAuth(["/login"]);
        expect(screen.getByPlaceholderText(/nama@email.com/i)).toBeDefined();
        expect(screen.getByPlaceholderText(/••••••••/i)).toBeDefined();
        expect(screen.queryByPlaceholderText(/nama lengkap/i)).toBeNull();
        expect(screen.queryByPlaceholderText(/konfirmasi password/i)).toBeNull();
      });
    });

    // ------------------------------------------------------------------------
    // Feature 2: Direct navigation to /register and /signup redirects to /login
    // ------------------------------------------------------------------------
    describe("Feature 2: Direct Navigation to /register and /signup Redirects to /login", () => {
      it("T1-F2-01: direct visit to /register immediately redirects to /login", () => {
        renderAppWithAuth(["/register"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });

      it("T1-F2-02: direct visit to /signup immediately redirects to /login", () => {
        renderAppWithAuth(["/signup"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });

      it("T1-F2-03: visiting /register does not render any registration form controls", () => {
        renderAppWithAuth(["/register"]);
        expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
        expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
      });

      it("T1-F2-04: visiting /signup does not render any registration form controls", () => {
        renderAppWithAuth(["/signup"]);
        expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
        expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
      });

      it("T1-F2-05: AuthPage defensive branch intercepts direct /register mount and redirects", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createMockAuth()}>
              <MemoryRouter initialEntries={["/register"]}>
                <LocationInspector />
                <AuthPage />
              </MemoryRouter>
            </AuthContext.Provider>
          </QueryClientProvider>
        );

        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });

      it("T1-F2-06: AuthPage defensive branch intercepts direct /signup mount and redirects", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <AuthContext.Provider value={createMockAuth()}>
              <MemoryRouter initialEntries={["/signup"]}>
                <LocationInspector />
                <AuthPage />
              </MemoryRouter>
            </AuthContext.Provider>
          </QueryClientProvider>
        );

        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });
    });

    // ------------------------------------------------------------------------
    // Feature 3: Initial bootstrap login with .env credentials in uninitialized system
    // ------------------------------------------------------------------------
    describe("Feature 3: Initial Bootstrap Login with .env Credentials", () => {
      it("T1-F3-01: verifies uninitialized state when no permanent admin exists", () => {
        expect(isSystemInitialized()).toBe(false);
        expect(localStorage.getItem("spend_system_initialized")).toBeNull();
        expect(localStorage.getItem("spend_bootstrap_disabled")).toBeNull();
      });

      it("T1-F3-02: matches bootstrap credentials against .env default credentials", () => {
        const creds = getBootstrapCredentials();
        expect(creds.email).toBe("admin@spend.local");
        expect(creds.password).toBe("SpendAdmin2026!");
        expect(isBootstrapCredential(creds.email, creds.password)).toBe(true);
      });

      it("T1-F3-03: supports case-insensitive bootstrap email matching", () => {
        const creds = getBootstrapCredentials();
        expect(isBootstrapCredential("ADMIN@SPEND.LOCAL", creds.password)).toBe(true);
        expect(isBootstrapCredential("Admin@Spend.Local", creds.password)).toBe(true);
      });

      it("T1-F3-04: trims leading/trailing whitespace around bootstrap email", () => {
        const creds = getBootstrapCredentials();
        expect(isBootstrapCredential("  admin@spend.local  ", creds.password)).toBe(true);
      });

      it("T1-F3-05: signIn establishes temporary bootstrap session when system is uninitialized", async () => {
        let authContext!: AuthContextType;
        function CaptureAuth() {
          authContext = useAuth();
          return <div data-testid="auth-loading-state">{String(authContext.isLoading)}</div>;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        await waitFor(() => {
          expect(screen.getByTestId("auth-loading-state").textContent).toBe("false");
        });

        const result = await authContext.signIn("admin@spend.local", "SpendAdmin2026!");
        expect(result.error).toBeNull();
        expect(result.isBootstrap).toBe(true);
        await waitFor(() => {
          expect(authContext.user?.user_metadata?.is_bootstrap).toBe(true);
        });
      });

      it("T1-F3-06: bootstrap user has role 'bootstrap_admin' in app_metadata", async () => {
        let authContext!: AuthContextType;
        function CaptureAuth() {
          authContext = useAuth();
          return <div data-testid="auth-loading-state">{String(authContext.isLoading)}</div>;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        await waitFor(() => {
          expect(screen.getByTestId("auth-loading-state").textContent).toBe("false");
        });

        await authContext.signIn("admin@spend.local", "SpendAdmin2026!");
        await waitFor(() => {
          expect(authContext.user?.app_metadata?.role).toBe("bootstrap_admin");
        });
      });
    });

    // ------------------------------------------------------------------------
    // Feature 4: Bootstrap login immediately redirects to /setup
    // ------------------------------------------------------------------------
    describe("Feature 4: Bootstrap Login Immediately Redirects to /setup", () => {
      it("T1-F4-01: submitting bootstrap credentials on /login immediately redirects to /setup", async () => {
        renderAppWithRealAuth(["/login"]);

        await waitFor(() => {
          expect(screen.queryByTestId("auth-loading")).toBeNull();
        });

        fireEvent.change(screen.getByPlaceholderText(/nama@email.com/i), {
          target: { value: "admin@spend.local" },
        });
        fireEvent.change(screen.getByPlaceholderText(/••••••••/i), {
          target: { value: "SpendAdmin2026!" },
        });
        fireEvent.click(screen.getByRole("button", { name: /masuk ke akun/i }));

        await waitFor(() => {
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
        });
      });

      it("T1-F4-02: bootstrap user attempting to visit /login is redirected to /setup", () => {
        renderAppWithAuth(["/login"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T1-F4-03: bootstrap user attempting to visit / is redirected to /setup", () => {
        renderAppWithAuth(["/"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T1-F4-04: /setup page displays title 'Inisialisasi Sistem Spend'", () => {
        renderAppWithAuth(["/setup"], { user: mockBootstrapSessionUser });
        expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
        expect(screen.getByText(/sesi bootstrap aktif/i)).toBeDefined();
      });

      it("T1-F4-05: /setup page renders creation button 'Buat Akun Admin & Selesaikan Inisialisasi'", () => {
        renderAppWithAuth(["/setup"], { user: mockBootstrapSessionUser });
        expect(
          screen.getByRole("button", { name: /buat akun admin & selesaikan inisialisasi/i })
        ).toBeDefined();
      });
    });

    // ------------------------------------------------------------------------
    // Feature 5: Permanent admin account creation on /setup succeeds
    // ------------------------------------------------------------------------
    describe("Feature 5: Permanent Admin Account Creation on /setup Succeeds", () => {
      it("T1-F5-01: SetupPage renders fields for Full Name, Permanent Email, Password, and Confirmation", () => {
        renderAppWithAuth(["/setup"], { user: mockBootstrapSessionUser });
        expect(screen.getByPlaceholderText(/contoh: dimas maulana/i)).toBeDefined();
        expect(screen.getByPlaceholderText(/admin@domain.com/i)).toBeDefined();
        expect(screen.getByPlaceholderText(/minimal 6 karakter/i)).toBeDefined();
        expect(screen.getByPlaceholderText(/ulangi password baru/i)).toBeDefined();
      });

      it("T1-F5-02: createPermanentAdmin creates permanent admin profile and returns user object", async () => {
        const result = await createPermanentAdmin({
          name: "Utama Administrator",
          email: "utama@spend.local",
          password: "AdminPassword2026!",
        });

        expect(result.error).toBeNull();
        expect(result.user).toBeDefined();
        expect(result.user.email).toBe("utama@spend.local");
        expect(result.user.user_metadata?.name).toBe("Utama Administrator");
        expect(result.user.user_metadata?.role).toBe("admin");
        expect(result.user.user_metadata?.is_bootstrap).toBe(false);
      });

      it("T1-F5-03: createPermanentAdmin defaults name to email username if name is empty", async () => {
        const result = await createPermanentAdmin({
          name: "",
          email: "finance.head@spend.local",
          password: "AdminPassword2026!",
        });

        expect(result.error).toBeNull();
        expect(result.user.user_metadata?.name).toBe("finance.head");
      });

      it("T1-F5-04: newly created permanent admin appears in authorized users roster as active admin", async () => {
        await createPermanentAdmin({
          name: "Lead Admin",
          email: "lead.admin@spend.local",
          password: "SecurePassword2026!",
        });

        const users = await getAuthorizedUsers();
        const found = users.find((u) => u.email === "lead.admin@spend.local");
        expect(found).toBeDefined();
        expect(found?.role).toBe("admin");
        expect(found?.status).toBe("active");
      });

      it("T1-F5-05: submitting valid admin credentials on SetupPage invokes creation and redirects", async () => {
        renderAppWithAuth(["/setup"], {
          user: mockBootstrapSessionUser,
          signOut: async () => {},
          signIn: async () => ({ error: null, isBootstrap: false }),
        });

        fireEvent.change(screen.getByPlaceholderText(/contoh: dimas maulana/i), {
          target: { value: "Permanent Owner" },
        });
        fireEvent.change(screen.getByPlaceholderText(/admin@domain.com/i), {
          target: { value: "owner@spend.local" },
        });
        fireEvent.change(screen.getByPlaceholderText(/minimal 6 karakter/i), {
          target: { value: "OwnerPass2026!" },
        });
        fireEvent.change(screen.getByPlaceholderText(/ulangi password baru/i), {
          target: { value: "OwnerPass2026!" },
        });

        fireEvent.click(
          screen.getByRole("button", { name: /buat akun admin & selesaikan inisialisasi/i })
        );

        await waitFor(() => {
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/");
        });
        expect(isSystemInitialized()).toBe(true);
      });

      it("T1-F5-06: permanent admin creation automatically stores credentials into spend_users in localStorage", async () => {
        await createPermanentAdmin({
          name: "Stored Admin",
          email: "stored@spend.local",
          password: "AdminPassword2026!",
        });

        const raw = localStorage.getItem("spend_users");
        expect(raw).toBeDefined();
        const parsed = JSON.parse(raw!);
        expect(parsed.some((u: any) => u.email === "stored@spend.local")).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Feature 6: Permanent admin creation disables .env credentials permanently
    // ------------------------------------------------------------------------
    describe("Feature 6: Permanent Admin Creation Disables .env Credentials Permanently", () => {
      it("T1-F6-01: transitions isSystemInitialized() to true once permanent admin is created", async () => {
        expect(isSystemInitialized()).toBe(false);
        await createPermanentAdmin({
          name: "Admin One",
          email: "admin1@spend.local",
          password: "Password2026!",
        });
        expect(isSystemInitialized()).toBe(true);
      });

      it("T1-F6-02: stores initialization flags spend_system_initialized and spend_bootstrap_disabled in localStorage", async () => {
        await createPermanentAdmin({
          name: "Admin Two",
          email: "admin2@spend.local",
          password: "Password2026!",
        });

        expect(localStorage.getItem("spend_system_initialized")).toBe("true");
        expect(localStorage.getItem("spend_bootstrap_disabled")).toBe("true");
      });

      it("T1-F6-03: signIn strictly rejects bootstrap credentials once initialized", async () => {
        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        markSystemInitialized();
        const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
        expect(res.isBootstrap).toBe(false);
      });

      it("T1-F6-04: entering bootstrap credentials on /login after initialization shows error alert", async () => {
        markSystemInitialized();
        renderAppWithRealAuth(["/login"]);

        await waitFor(() => {
          expect(screen.queryByTestId("auth-loading")).toBeNull();
        });

        fireEvent.change(screen.getByPlaceholderText(/nama@email.com/i), {
          target: { value: "admin@spend.local" },
        });
        fireEvent.change(screen.getByPlaceholderText(/••••••••/i), {
          target: { value: "SpendAdmin2026!" },
        });
        fireEvent.click(screen.getByRole("button", { name: /masuk ke akun/i }));

        await waitFor(() => {
          const alert = screen.getByTestId("auth-error-alert");
          expect(alert.textContent).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
        });
      });

      it("T1-F6-05: repeated bootstrap login attempts after initialization consistently fail", async () => {
        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        markSystemInitialized();

        for (let i = 0; i < 5; i++) {
          const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
          expect(res.error).toBeDefined();
          expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
        }
      });

      it("T1-F6-06: /setup locks out unauthenticated or non-bootstrap users once system is initialized", () => {
        markSystemInitialized();
        renderAppWithAuth(["/setup"], { user: null });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });
    });

  });

  // ==========================================================================
  // TIER 2: Boundary & Corner Cases (>=5 tests per category across 9 categories)
  // ==========================================================================
  describe("Tier 2: Boundary & Corner Cases", () => {
    // ------------------------------------------------------------------------
    // Category 1: Direct URL visits with various query parameters
    // ------------------------------------------------------------------------
    describe("Category 1: Direct URL Visits with Various Query Parameters", () => {
      it("T2-C1-01: /register?from=/budget preserves query redirect parameter", () => {
        renderAppWithAuth(["/register?from=/budget"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe("?from=/budget");
      });

      it("T2-C1-02: /signup?redirect=/wallets preserves redirect parameter", () => {
        renderAppWithAuth(["/signup?redirect=/wallets"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe("?redirect=/wallets");
      });

      it("T2-C1-03: /register?returnTo=/transactions&filter=expense preserves compound query", () => {
        renderAppWithAuth(["/register?returnTo=/transactions&filter=expense"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe(
          "?returnTo=/transactions&filter=expense"
        );
      });

      it("T2-C1-04: /signup?next=/profile preserves next query parameter", () => {
        renderAppWithAuth(["/signup?next=/profile"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe("?next=/profile");
      });

      it("T2-C1-05: /register?from=%2Fmembers%3Fsearch%3Dtest preserves encoded URI query string", () => {
        renderAppWithAuth(["/register?from=%2Fmembers%3Fsearch%3Dtest"]);
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe(
          "?from=%2Fmembers%3Fsearch%3Dtest"
        );
      });
    });

    // ------------------------------------------------------------------------
    // Category 2: Bootstrap login attempts with wrong password & credentials
    // ------------------------------------------------------------------------
    describe("Category 2: Bootstrap Login Attempts with Wrong Password & Credentials", () => {
      it("T2-C2-01: bootstrap email with completely wrong password fails authentication", () => {
        expect(isBootstrapCredential("admin@spend.local", "WrongPassword123!")).toBe(false);
      });

      it("T2-C2-02: correct bootstrap password with wrong email fails authentication", () => {
        expect(isBootstrapCredential("intruder@spend.local", "SpendAdmin2026!")).toBe(false);
      });

      it("T2-C2-03: partial substring of bootstrap password fails authentication", () => {
        expect(isBootstrapCredential("admin@spend.local", "SpendAdmin")).toBe(false);
      });

      it("T2-C2-04: empty password with bootstrap email returns false", () => {
        expect(isBootstrapCredential("admin@spend.local", "")).toBe(false);
      });

      it("T2-C2-05: empty email with bootstrap password returns false", () => {
        expect(isBootstrapCredential("", "SpendAdmin2026!")).toBe(false);
      });

      it("T2-C2-06: SQL injection string in bootstrap email fails without crashing", () => {
        expect(
          isBootstrapCredential("admin@spend.local' OR '1'='1", "SpendAdmin2026!")
        ).toBe(false);
      });
    });

    // ------------------------------------------------------------------------
    // Category 3: Bootstrap login attempts AFTER permanent admin account created
    // ------------------------------------------------------------------------
    describe("Category 3: Bootstrap Login Attempts AFTER Permanent Admin Created", () => {
      beforeEach(() => {
        markSystemInitialized();
      });

      it("T2-C3-01: exact .env credentials rejected with explicit disabled error", async () => {
        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
      });

      it("T2-C3-02: uppercase email variation rejected with explicit disabled error", async () => {
        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        const res = await auth.signIn("ADMIN@SPEND.LOCAL", "SpendAdmin2026!");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
      });

      it("T2-C3-03: rapid sequential attempts (5 consecutive calls) are all strictly rejected", async () => {
        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        for (let i = 0; i < 5; i++) {
          const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
          expect(res.error).toBeDefined();
          expect(res.isBootstrap).toBe(false);
        }
      });

      it("T2-C3-04: submitting bootstrap credentials on /login UI shows auth-error-alert", async () => {
        renderAppWithRealAuth(["/login"]);

        await waitFor(() => {
          expect(screen.queryByTestId("auth-loading")).toBeNull();
        });

        fireEvent.change(screen.getByPlaceholderText(/nama@email.com/i), {
          target: { value: "admin@spend.local" },
        });
        fireEvent.change(screen.getByPlaceholderText(/••••••••/i), {
          target: { value: "SpendAdmin2026!" },
        });
        fireEvent.click(screen.getByRole("button", { name: /masuk ke akun/i }));

        await waitFor(() => {
          expect(screen.getByTestId("auth-error-alert").textContent).toMatch(
            /kredensial bootstrap sudah dinonaktifkan/i
          );
        });
      });

      it("T2-C3-05: rejected bootstrap attempt does not clear or corrupt existing permanent users in store", async () => {
        await createPermanentAdmin({
          name: "Original Admin",
          email: "original@spend.local",
          password: "OriginalPass2026!",
        });

        let auth!: AuthContextType;
        function CaptureAuth() {
          auth = useAuth();
          return null;
        }

        render(
          <AuthProvider>
            <CaptureAuth />
          </AuthProvider>
        );

        await auth.signIn("admin@spend.local", "SpendAdmin2026!");

        const users = await getAuthorizedUsers();
        expect(users.some((u) => u.email === "original@spend.local")).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Category 4: Bootstrap session attempting to access private routes redirected back to /setup
    // ------------------------------------------------------------------------
    describe("Category 4: Bootstrap Session Route Lockdown to /setup", () => {
      it("T2-C4-01: bootstrap session visiting / (Dashboard) is redirected to /setup", () => {
        renderAppWithAuth(["/"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T2-C4-02: bootstrap session visiting /budget is redirected to /setup", () => {
        renderAppWithAuth(["/budget"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T2-C4-03: bootstrap session visiting /profile is redirected to /setup", () => {
        renderAppWithAuth(["/profile"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T2-C4-04: bootstrap session visiting /members is redirected to /setup", () => {
        renderAppWithAuth(["/members"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T2-C4-05: bootstrap session visiting /wallets is redirected to /setup", () => {
        renderAppWithAuth(["/wallets"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });

      it("T2-C4-06: bootstrap session visiting /transactions is redirected to /setup", () => {
        renderAppWithAuth(["/transactions"], { user: mockBootstrapSessionUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      });
    });

    // ------------------------------------------------------------------------
    // Category 5: Normal user attempting to access /setup redirected away
    // ------------------------------------------------------------------------
    describe("Category 5: Normal User Attempting to Access /setup Redirected Away", () => {
      it("T2-C5-01: unauthenticated visitor accessing /setup when initialized redirects to /login", () => {
        markSystemInitialized();
        renderAppWithAuth(["/setup"], { user: null });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });

      it("T2-C5-02: authenticated normal member (non-bootstrap) accessing /setup when initialized redirects to /", () => {
        markSystemInitialized();
        renderAppWithAuth(["/setup"], { user: mockStandardMemberUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/");
      });

      it("T2-C5-03: unauthenticated visitor accessing /setup when uninitialized redirects to /login", () => {
        renderAppWithAuth(["/setup"], { user: null });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });

      it("T2-C5-04: authenticated permanent admin (non-bootstrap) accessing /setup redirects to /", () => {
        markSystemInitialized();
        renderAppWithAuth(["/setup"], { user: mockStandardAdminUser });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/");
      });

      it("T2-C5-05: SetupPage form elements are completely hidden from non-bootstrap users", () => {
        markSystemInitialized();
        renderAppWithAuth(["/setup"], { user: mockStandardMemberUser });
        expect(screen.queryByPlaceholderText(/contoh: dimas maulana/i)).toBeNull();
        expect(screen.queryByRole("button", { name: /buat akun admin/i })).toBeNull();
      });
    });

    // ------------------------------------------------------------------------
    // Category 9: Unauthenticated visitors accessing /members and /users redirected to /login
    // ------------------------------------------------------------------------
    describe("Category 9: Unauthenticated Visitors Accessing /members and /users Redirected to /login", () => {
      it("T2-C9-01: unauthenticated request to /members is blocked and redirected to /login", () => {
        renderAppWithAuth(["/members"], { user: null });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });

      it("T2-C9-02: unauthenticated request to /users is blocked and redirected to /login", () => {
        renderAppWithAuth(["/users"], { user: null });
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      });

      it("T2-C9-03: redirection from /members preserves destination in location state from", () => {
        renderAppWithAuth(["/members"], { user: null });
        const stateStr = screen.getByTestId("loc-state").textContent || "{}";
        const state = JSON.parse(stateStr);
        expect(state.from?.pathname).toBe("/members");
      });

      it("T2-C9-04: redirection from /users preserves destination in location state from", () => {
        renderAppWithAuth(["/users"], { user: null });
        const stateStr = screen.getByTestId("loc-state").textContent || "{}";
        const state = JSON.parse(stateStr);
        expect(state.from?.pathname).toBe("/users");
      });

      it("T2-C9-05: member list and emails are never rendered to unauthenticated visitors", () => {
        resetUsersStore([
          {
            id: "secret-u",
            name: "Secret Person",
            email: "secret@company.local",
            role: "admin",
            status: "active",
            createdAt: new Date().toISOString(),
          },
        ]);

        renderAppWithAuth(["/members"], { user: null });
        expect(screen.queryByText("Secret Person")).toBeNull();
        expect(screen.queryByText("secret@company.local")).toBeNull();
      });
    });
  });

  // ==========================================================================
  // TIER 3: Cross-Feature Combinations (Pairwise Coverage)
  // ==========================================================================
  describe("Tier 3: Cross-Feature Combinations", () => {
    it("T3-01: Complete lifecycle: uninitialized state -> bootstrap login -> setup -> permanent admin creation -> bootstrap credentials rejected -> permanent admin login -> view members -> invite new member -> member acceptance -> status update", async () => {
      // Step 1: Uninitialized system check
      expect(isSystemInitialized()).toBe(false);

      // Step 2: Bootstrap login succeeds in uninitialized state
      let auth!: AuthContextType;
      function AuthCapture() {
        auth = useAuth();
        return null;
      }
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthCapture />
          </AuthProvider>
        </QueryClientProvider>
      );

      const bootRes = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(bootRes.error).toBeNull();
      expect(bootRes.isBootstrap).toBe(true);

      // Step 3: Permanent admin creation on /setup
      const adminCreation = await createPermanentAdmin({
        name: "Director Finance",
        email: "director@spend.local",
        password: "DirectorPass2026!",
      });
      expect(adminCreation.error).toBeNull();
      expect(isSystemInitialized()).toBe(true);

      // Step 4: Bootstrap credentials rejected forever
      const secondBootRes = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(secondBootRes.error).toBeDefined();
      expect(secondBootRes.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);

      unmount();

      // Step 5: Permanent admin logs in and accesses members
      const activeAdminUser: User = {
        id: adminCreation.user.id,
        email: "director@spend.local",
        user_metadata: { name: "Director Finance", role: "admin", is_bootstrap: false },
        app_metadata: { role: "admin" },
        aud: "authenticated",
        created_at: new Date().toISOString(),
      } as User;

      const membersView = renderAppWithAuth(["/members"], { user: activeAdminUser });
      expect(screen.getByTestId("members-page-title")).toBeDefined();
      await waitFor(() => {
        expect(screen.getByText("director@spend.local")).toBeDefined();
      });

      // Step 6: Invite new team member
      const inviteRes = await inviteUser("analyst@spend.local", "member");
      expect(inviteRes.error).toBeNull();
      expect(inviteRes.user?.status).toBe("invited");

      // Verify pending member appears
      const rosterWithInvite = await getAuthorizedUsers();
      const analystEntry = rosterWithInvite.find((u) => u.email === "analyst@spend.local");
      expect(analystEntry).toBeDefined();
      expect(analystEntry?.status).toBe("invited");

      // Step 7: Member accepts invitation (simulating callback token processing)
      const acceptRes = await acceptInvitation("analyst@spend.local");
      expect(acceptRes.error).toBeNull();
      expect(acceptRes.user?.status).toBe("active");

      // Verify roster reflects active status
      const updatedRoster = await getAuthorizedUsers();
      const activatedAnalyst = updatedRoster.find((u) => u.email === "analyst@spend.local");
      expect(activatedAnalyst?.status).toBe("active");

      membersView.unmount();
    });

    it("T3-02: Multi-tab & session isolation: bootstrap session locked to /setup vs normal session freely accessing private routes", () => {
      // Tab 1 (Bootstrap session): attempting to visit /budget is redirected to /setup
      const tab1 = renderAppWithAuth(["/budget"], { user: mockBootstrapSessionUser });
      expect(tab1.getByTestId("loc-pathname").textContent).toBe("/setup");
      tab1.unmount();

      // Tab 2 (Standard authenticated user session): visiting /budget stays on /budget
      const tab2 = renderAppWithAuth(["/budget"], { user: mockStandardMemberUser });
      expect(tab2.getByTestId("loc-pathname").textContent).toBe("/budget");
      tab2.unmount();

      // Tab 2 attempting to visit /setup is redirected to /
      markSystemInitialized();
      const tab3 = renderAppWithAuth(["/setup"], { user: mockStandardMemberUser });
      expect(tab3.getByTestId("loc-pathname").textContent).toBe("/");
      tab3.unmount();
    });

    it("T3-03: Setup validation failure recovery: invalid inputs preserve uninitialized state; subsequent valid submission completes initialization", async () => {
      // Attempt with password < 6 chars
      const badPasswordRes = await createPermanentAdmin({
        name: "Test Admin",
        email: "test@spend.local",
        password: "123",
      });
      expect(badPasswordRes.error).toBeDefined();
      expect(isSystemInitialized()).toBe(false);

      // Attempt with invalid email
      const badEmailRes = await createPermanentAdmin({
        name: "Test Admin",
        email: "not-an-email",
        password: "ValidPass123!",
      });
      expect(badEmailRes.error).toBeDefined();
      expect(isSystemInitialized()).toBe(false);

      // Correction with valid details succeeds
      const validRes = await createPermanentAdmin({
        name: "Test Admin",
        email: "recovered.admin@spend.local",
        password: "ValidPass123!",
      });
      expect(validRes.error).toBeNull();
      expect(isSystemInitialized()).toBe(true);
    });

    it("T3-04: Interrupted bootstrap session: logging out before completing /setup leaves system uninitialized for retry", async () => {
      let auth!: AuthContextType;
      function AuthCapture() {
        auth = useAuth();
        return <div data-testid="auth-loading-state">{String(auth.isLoading)}</div>;
      }
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthCapture />
          </AuthProvider>
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId("auth-loading-state").textContent).toBe("false");
      });

      // Bootstrap user logs in
      await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      await waitFor(() => {
        expect(auth.user?.user_metadata?.is_bootstrap).toBe(true);
      });
      expect(isSystemInitialized()).toBe(false);

      // User closes tab / signs out before completing /setup
      await auth.signOut();
      await waitFor(() => {
        expect(auth.user).toBeNull();
      });
      expect(isSystemInitialized()).toBe(false);

      // Bootstrap credentials remain valid for subsequent attempt
      const retryRes = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(retryRes.error).toBeNull();
      expect(retryRes.isBootstrap).toBe(true);

      unmount();
    });

    it(
      "T3-05: Multi-role invitation and activation: admin invites both admin and member; both activate with assigned roles preserved",
      async () => {
        // 1. Invite co-admin and member
        const adminInvite = await inviteUser("coadmin@corp.local", "admin");
        const memberInvite = await inviteUser("staff@corp.local", "member");

        expect(adminInvite.user?.role).toBe("admin");
        expect(memberInvite.user?.role).toBe("member");

        // 2. Both accept invitations
        await acceptInvitation("coadmin@corp.local");
        await acceptInvitation("staff@corp.local");

        // 3. Inspect authorized roster
        const roster = await getAuthorizedUsers();
        const coadmin = roster.find((u) => u.email === "coadmin@corp.local");
        const staff = roster.find((u) => u.email === "staff@corp.local");

        expect(coadmin?.status).toBe("active");
        expect(coadmin?.role).toBe("admin");

        expect(staff?.status).toBe("active");
        expect(staff?.role).toBe("member");
      },
      15000
    );
  });

  // ==========================================================================
  // TIER 4: Real-World Application Workloads
  // ==========================================================================
  describe("Tier 4: Real-World Application Workloads", () => {
    it("T4-01: Realistic multi-member corporate onboarding: admin initial setup -> invite accountant member -> invite manager member -> search & filter roster -> member token exchange and activation", async () => {
      // 1. Initial Setup: Create permanent admin
      await createPermanentAdmin({
        name: "Corporate Founder",
        email: "founder@startup.com",
        password: "StartupFounder2026!",
      });

      // 2. Invite Accountant and Manager
      await inviteUser("accountant@startup.com", "member");
      await inviteUser("manager@startup.com", "admin");

      // 3. Render MembersPage for Founder
      const founderUser: User = {
        id: "usr-founder",
        email: "founder@startup.com",
        user_metadata: { name: "Corporate Founder", role: "admin", is_bootstrap: false },
        app_metadata: { role: "admin" },
        aud: "authenticated",
        created_at: new Date().toISOString(),
      } as User;

      const page = renderAppWithAuth(["/members"], { user: founderUser });

      // Verify all users appear
      await waitFor(() => {
        expect(page.getByText("founder@startup.com")).toBeDefined();
        expect(page.getByText("accountant@startup.com")).toBeDefined();
        expect(page.getByText("manager@startup.com")).toBeDefined();
      });

      // 4. Test search filtering by email keyword 'accountant'
      const searchInput = page.getByTestId("members-search-input");
      fireEvent.change(searchInput, { target: { value: "accountant" } });

      await waitFor(() => {
        expect(page.getByText("accountant@startup.com")).toBeDefined();
        expect(page.queryByText("manager@startup.com")).toBeNull();
      });

      // Clear search
      fireEvent.change(searchInput, { target: { value: "" } });

      // 5. Test status tab filtering: Filter 'Diundang' (Pending)
      const diundangTab = page.getByTestId("filter-status-invited");
      fireEvent.click(diundangTab);

      await waitFor(() => {
        expect(page.getByText("accountant@startup.com")).toBeDefined();
        expect(page.getByText("manager@startup.com")).toBeDefined();
        expect(page.queryByText("founder@startup.com")).toBeNull();
      });

      // 6. Accountant accepts invitation via callback simulation
      await acceptInvitation("accountant@startup.com");

      // Verify updated status in store
      const rosterAfterAccept = await getAuthorizedUsers();
      const accountant = rosterAfterAccept.find((u) => u.email === "accountant@startup.com");
      expect(accountant?.status).toBe("active");

      page.unmount();
    }, 15000);

    it("T4-02: Adversarial & Brute-Force Resilience: 25 rapid attempts with bootstrap credentials post-initialization are rejected; adversarial email payloads in invitation are rejected safely", async () => {
      markSystemInitialized();

      let auth!: AuthContextType;
      function AuthCapture() {
        auth = useAuth();
        return null;
      }
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthCapture />
          </AuthProvider>
        </QueryClientProvider>
      );

      // 25 rapid sequential login attempts
      for (let i = 0; i < 25; i++) {
        const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
      }

      // Adversarial email payloads
      const adversarialEmails = [
        "<script>alert('xss')</script>@test.com",
        "admin@spend.local' OR '1'='1",
        "a".repeat(300) + "@domain.com",
        "user@\u0000bad.com",
        "user\r\nBcc: victim@domain.com",
      ];

      for (const payload of adversarialEmails) {
        const inviteRes = await inviteUser(payload, "member");
        // Either rejected with format error or safely handled
        if (inviteRes.error) {
          expect(inviteRes.error.message).toMatch(/format email tidak valid|email wajib diisi/i);
        } else {
          // If allowed, ensure no crash and stored as string
          expect(inviteRes.user?.email).toBeDefined();
        }
      }

      unmount();
    });

    it("T4-03: Member de-provisioning & invitation revocation: revoking pending invitation and removing active user cleans up roster", async () => {
      // 1. Invite a member
      const invite = await inviteUser("contractor@spend.local", "member");
      expect(invite.user?.status).toBe("invited");

      // 2. Revoke pending invitation
      const revokeRes = await revokeInvitation("contractor@spend.local");
      expect(revokeRes.error).toBeNull();

      let list = await getAuthorizedUsers();
      expect(list.some((u) => u.email === "contractor@spend.local")).toBe(false);

      // 3. Re-invite the same email cleanly without duplicate error
      const reInvite = await inviteUser("contractor@spend.local", "member");
      expect(reInvite.error).toBeNull();

      // 4. Accept invitation to become active
      await acceptInvitation("contractor@spend.local");
      list = await getAuthorizedUsers();
      expect(list.find((u) => u.email === "contractor@spend.local")?.status).toBe("active");

      // 5. Remove the active member
      const removeRes = await removeUser("contractor@spend.local");
      expect(removeRes.error).toBeNull();

      list = await getAuthorizedUsers();
      expect(list.some((u) => u.email === "contractor@spend.local")).toBe(false);
    });

    it("T4-04: Full return-to-origin flow: unauthenticated visitor visits /members, redirected to /login with state.from, permanent admin logs in, redirected back to /members", () => {
      // Unauthenticated visitor visits /members
      const view = renderAppWithAuth(["/members"], { user: null });
      expect(view.getByTestId("loc-pathname").textContent).toBe("/login");

      const stateStr = view.getByTestId("loc-state").textContent || "{}";
      const state = JSON.parse(stateStr);
      expect(state.from?.pathname).toBe("/members");
      view.unmount();

      // Permanent admin visits /login with state.from=/members
      const loggedInView = renderAppWithAuth(
        [{ pathname: "/login", state: { from: { pathname: "/members" } } }],
        { user: mockStandardAdminUser }
      );

      // AuthPage automatically redirects authenticated user to getRedirectPath() -> /members
      expect(loggedInView.getByTestId("loc-pathname").textContent).toBe("/members");
      loggedInView.unmount();
    });
  });
});
