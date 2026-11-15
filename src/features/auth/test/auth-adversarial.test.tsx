import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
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
import { AppRoutes } from "@/App";
import { AuthPage, SetupPage } from "@/features/auth";

// Debug inspector to assert current location in MemoryRouter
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
    defaultOptions: { queries: { retry: false } },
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

const mockBootstrapUser: User = {
  id: "bootstrap-admin-session",
  app_metadata: { role: "bootstrap_admin" },
  user_metadata: {
    name: "Bootstrap Administrator",
    is_bootstrap: true,
  },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "admin@spend.local",
} as User;

const mockPermanentAdminUser: User = {
  id: "admin-perm-1",
  app_metadata: { role: "admin" },
  user_metadata: {
    name: "Permanent Administrator",
    role: "admin",
    is_bootstrap: false,
  },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "permanent@spend.local",
} as User;

const mockRegularMemberUser: User = {
  id: "member-1",
  app_metadata: { role: "member" },
  user_metadata: {
    name: "Regular Member",
    role: "member",
    is_bootstrap: false,
  },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "member@spend.local",
} as User;

describe("Challenger 1: Adversarial Verification of Auth & Bootstrap (R1, R2)", () => {
  beforeEach(() => {
    resetBootstrapState();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  // ==========================================================================
  // Section 1: Public Registration Restrictions & Route Bypasses
  // ==========================================================================
  describe("Adversarial Attack Vector 1: Public Registration Bypass Resistance", () => {
    it("ATTACK 1.1: Direct visit to /register with query params (?mode=register&bypass=1) redirects to /login", () => {
      renderAppWithAuth(["/register?mode=register&bypass=1"]);

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.getByTestId("loc-search").textContent).toBe("?mode=register&bypass=1");
      expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /daftar/i })).toBeNull();
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
    });

    it("ATTACK 1.2: Direct visit to /signup with malicious open-redirect parameter redirects to /login", () => {
      renderAppWithAuth(["/signup?from=https://malicious-phishing.com/steal-creds"]);

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.getByTestId("loc-search").textContent).toBe("?from=https://malicious-phishing.com/steal-creds");
      expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
    });

    it("ATTACK 1.3: History state manipulation with state={{ isRegister: true, role: 'admin' }} is redirected to /login", () => {
      renderAppWithAuth([
        {
          pathname: "/register",
          state: { isRegister: true, role: "admin", backdoor: true },
        },
      ]);

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /buat akun/i })).toBeNull();
    });

    it("ATTACK 1.4: Direct mounting of AuthPage at /register defensively self-redirects to /login", () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthContext.Provider value={createMockAuth({ user: null })}>
            <MemoryRouter initialEntries={["/register?ref=directMount"]}>
              <LocationInspector />
              <AuthPage />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.getByTestId("loc-search").textContent).toBe("?ref=directMount");
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      expect(screen.queryByRole("tab", { name: /daftar/i })).toBeNull();
    });

    it("ATTACK 1.5: Direct mounting of AuthPage at /signup defensively self-redirects to /login", () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthContext.Provider value={createMockAuth({ user: null })}>
            <MemoryRouter initialEntries={["/signup"]}>
              <LocationInspector />
              <AuthPage />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
    });

    it("ATTACK 1.6: Strict DOM audit of AuthPage confirms complete absence of registration tabs, links, and forms", () => {
      renderAppWithAuth(["/login"]);

      expect(screen.queryByRole("tablist")).toBeNull();
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByText(/daftar akun baru/i)).toBeNull();
      expect(screen.queryByText(/belum punya akun/i)).toBeNull();
      expect(screen.queryByRole("link", { name: /daftar/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /daftar/i })).toBeNull();

      // Confirms clear notice that app is invite-only
      expect(
        screen.getByText(/akses aplikasi berbasis undangan/i)
      ).toBeDefined();
    });
  });

  // ==========================================================================
  // Section 2: Bootstrap Credential Reuse & Invalidation Attacks
  // ==========================================================================
  describe("Adversarial Attack Vector 2: Bootstrap Credential Invalidation & Abuse", () => {
    it("ATTACK 2.1: Valid bootstrap credentials succeed when system is uninitialized", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }

      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      expect(isSystemInitialized()).toBe(false);
      const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(res.error).toBeNull();
      expect(res.isBootstrap).toBe(true);
    });

    it("ATTACK 2.2: Bootstrap authentication handles whitespace and case normalization before initialization", () => {
      expect(isBootstrapCredential("  ADMIN@SPEND.LOCAL  ", "SpendAdmin2026!")).toBe(true);
      expect(isBootstrapCredential("Admin@Spend.Local", "SpendAdmin2026!")).toBe(true);
      expect(isBootstrapCredential("\tadmin@spend.local\n", "SpendAdmin2026!")).toBe(true);
    });

    it("ATTACK 2.3: Password case, whitespace, or invalid password tampering is strictly rejected", () => {
      // Case sensitive password
      expect(isBootstrapCredential("admin@spend.local", "spendadmin2026!")).toBe(false);
      expect(isBootstrapCredential("admin@spend.local", "SPENDADMIN2026!")).toBe(false);
      // Spaces around password must not match
      expect(isBootstrapCredential("admin@spend.local", " SpendAdmin2026! ")).toBe(false);
      // Partial prefix/suffix
      expect(isBootstrapCredential("admin@spend.local", "SpendAdmin2026")).toBe(false);
      expect(isBootstrapCredential("admin@spend.local", "SpendAdmin2026!!")).toBe(false);
    });

    it("ATTACK 2.4: Permanent admin creation permanently disables bootstrap credentials (exact email)", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      // Create permanent admin
      const createRes = await createPermanentAdmin({
        name: "Permanent Admin",
        email: "perm.admin@spend.local",
        password: "PermanentPassword2026!",
      });
      expect(createRes.error).toBeNull();
      expect(isSystemInitialized()).toBe(true);

      // Subsequent login using bootstrap credentials MUST be rejected
      const reuseRes = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(reuseRes.error).toBeDefined();
      expect(reuseRes.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
      expect(reuseRes.isBootstrap).toBe(false);
    });

    it("ATTACK 2.5: Subsequent login attempt with UPPERCASE email variant is rejected after initialization", async () => {
      markSystemInitialized();

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signIn("ADMIN@SPEND.LOCAL", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });

    it("ATTACK 2.6: Subsequent login attempt with whitespace padding is rejected after initialization", async () => {
      markSystemInitialized();

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signIn("   admin@spend.local\t", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });

    it("ATTACK 2.7: Race condition stress test: 30 concurrent bootstrap signIn attempts after initialization all fail", async () => {
      markSystemInitialized();

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const attempts = Array.from({ length: 30 }, (_, i) =>
        auth.signIn(
          i % 2 === 0 ? "admin@spend.local" : "ADMIN@SPEND.LOCAL",
          "SpendAdmin2026!"
        )
      );

      const results = await Promise.all(attempts);
      for (const res of results) {
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
        expect(res.isBootstrap).toBe(false);
      }
    });

    it("ATTACK 2.8: Storage tampering resilience: removing spend_system_initialized while spend_bootstrap_disabled remains", async () => {
      markSystemInitialized();
      // Attacker tampers with localStorage to delete spend_system_initialized
      localStorage.removeItem("spend_system_initialized");

      expect(isSystemInitialized()).toBe(true);

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });

    it("ATTACK 2.9: Storage tampering resilience: explicitly setting spend_system_initialized='false' while spend_bootstrap_disabled='true'", async () => {
      markSystemInitialized();
      // Attacker attempts to spoof false value
      localStorage.setItem("spend_system_initialized", "false");

      expect(isSystemInitialized()).toBe(true);

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });

    it("ATTACK 2.10: In-memory initialized flag protects against total localStorage wipe within same runtime session", async () => {
      markSystemInitialized();
      // Attacker attempts total wipe of localStorage
      localStorage.clear();

      // memoryInitialized is true in this runtime
      expect(isSystemInitialized()).toBe(true);

      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });
  });

  // ==========================================================================
  // Section 3: Bootstrap Session Route Lockdown (No Escape)
  // ==========================================================================
  describe("Adversarial Attack Vector 3: Bootstrap Session Lockdown Across ALL Protected Routes", () => {
    const protectedRoutes = [
      { path: "/", name: "Dashboard" },
      { path: "/budget", name: "Budget" },
      { path: "/wallets", name: "Wallets" },
      { path: "/members", name: "Members" },
      { path: "/users", name: "Users alias" },
      { path: "/profile", name: "Profile" },
      { path: "/inbox", name: "Inbox" },
      { path: "/transactions", name: "Transactions" },
      { path: "/debts", name: "Debts" },
      { path: "/goals", name: "Goals" },
      { path: "/recurring", name: "Recurring" },
      { path: "/reports", name: "Reports" },
      { path: "/advisor", name: "Advisor" },
    ];

    for (const route of protectedRoutes) {
      it(`ATTACK 3.X: Bootstrap session attempting to navigate to ${route.path} (${route.name}) is strictly redirected to /setup`, () => {
        renderAppWithAuth([route.path], {
          user: mockBootstrapUser,
          isLoading: false,
        });

        expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
        expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
        expect(screen.getByText(/sesi bootstrap aktif/i)).toBeDefined();
      });
    }

    it("ATTACK 3.15: Bootstrap session attempting to navigate to /login is redirected to /setup", () => {
      renderAppWithAuth(["/login"], {
        user: mockBootstrapUser,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
    });

    it("ATTACK 3.16: Bootstrap session attempting to navigate to /register is redirected through /login to /setup", () => {
      renderAppWithAuth(["/register"], {
        user: mockBootstrapUser,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
    });

    it("ATTACK 3.17: Bootstrap session attempting to navigate to removed /investments is redirected through fallback / to /setup", () => {
      renderAppWithAuth(["/investments"], {
        user: mockBootstrapUser,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/setup");
      expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
    });
  });

  // ==========================================================================
  // Section 4: SetupPage Direct Access Control & Form Hardening
  // ==========================================================================
  describe("Adversarial Attack Vector 4: SetupPage Access Control & Input Hardening", () => {
    it("ATTACK 4.1: Unauthenticated visitor accessing /setup after system is initialized is redirected to /login", () => {
      markSystemInitialized();

      renderAppWithAuth(["/setup"], {
        user: null,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.queryByText(/inisialisasi sistem spend/i)).toBeNull();
    });

    it("ATTACK 4.2: Normal authenticated non-bootstrap user accessing /setup after initialization is redirected to /", () => {
      markSystemInitialized();

      renderAppWithAuth(["/setup"], {
        user: mockPermanentAdminUser,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/");
      expect(screen.queryByText(/inisialisasi sistem spend/i)).toBeNull();
    });

    it("ATTACK 4.3: Regular member accessing /setup after initialization is redirected to /", () => {
      markSystemInitialized();

      renderAppWithAuth(["/setup"], {
        user: mockRegularMemberUser,
        isLoading: false,
      });

      expect(screen.getByTestId("loc-pathname").textContent).toBe("/");
      expect(screen.queryByText(/inisialisasi sistem spend/i)).toBeNull();
    });

    it("ATTACK 4.4: Unauthenticated visitor accessing /setup when UNINITIALIZED is redirected to /login", () => {
      // System is uninitialized, but user has NOT logged in via bootstrap credentials
      expect(isSystemInitialized()).toBe(false);

      renderAppWithAuth(["/setup"], {
        user: null,
        isLoading: false,
      });

      // Must be redirected to /login to log in with bootstrap credentials first
      expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
      expect(screen.queryByText(/inisialisasi sistem spend/i)).toBeNull();
    });

    it("ATTACK 4.5: SetupPage form submission with invalid email format is blocked with error alert", async () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthContext.Provider value={createMockAuth({ user: mockBootstrapUser })}>
            <MemoryRouter initialEntries={["/setup"]}>
              <SetupPage />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      fireEvent.change(screen.getByPlaceholderText(/contoh: dimas maulana/i), {
        target: { value: "Admin Tester" },
      });
      fireEvent.change(screen.getByPlaceholderText(/admin@domain.com/i), {
        target: { value: "invalid-email-without-at" },
      });
      fireEvent.change(screen.getByPlaceholderText(/minimal 6 karakter/i), {
        target: { value: "password123" },
      });
      fireEvent.change(screen.getByPlaceholderText(/ulangi password baru/i), {
        target: { value: "password123" },
      });

      const form = screen.getByRole("button", { name: /buat akun admin/i }).closest("form")!;
      fireEvent.submit(form);

      await waitFor(() => {
        expect(screen.getByTestId("setup-error-alert").textContent).toMatch(
          /format email tidak valid/i
        );
      });
      expect(isSystemInitialized()).toBe(false);
    });

    it("ATTACK 4.6: SetupPage form submission with short password (<6 chars) is blocked with error alert", async () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthContext.Provider value={createMockAuth({ user: mockBootstrapUser })}>
            <MemoryRouter initialEntries={["/setup"]}>
              <SetupPage />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      fireEvent.change(screen.getByPlaceholderText(/contoh: dimas maulana/i), {
        target: { value: "Admin Tester" },
      });
      fireEvent.change(screen.getByPlaceholderText(/admin@domain.com/i), {
        target: { value: "admin@company.com" },
      });
      fireEvent.change(screen.getByPlaceholderText(/minimal 6 karakter/i), {
        target: { value: "12345" },
      });
      fireEvent.change(screen.getByPlaceholderText(/ulangi password baru/i), {
        target: { value: "12345" },
      });

      fireEvent.click(screen.getByRole("button", { name: /buat akun admin/i }));

      await waitFor(() => {
        expect(screen.getByTestId("setup-error-alert").textContent).toMatch(
          /password minimal harus 6 karakter/i
        );
      });
      expect(isSystemInitialized()).toBe(false);
    });

    it("ATTACK 4.7: SetupPage form submission with password mismatch is blocked with error alert", async () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthContext.Provider value={createMockAuth({ user: mockBootstrapUser })}>
            <MemoryRouter initialEntries={["/setup"]}>
              <SetupPage />
            </MemoryRouter>
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      fireEvent.change(screen.getByPlaceholderText(/contoh: dimas maulana/i), {
        target: { value: "Admin Tester" },
      });
      fireEvent.change(screen.getByPlaceholderText(/admin@domain.com/i), {
        target: { value: "admin@company.com" },
      });
      fireEvent.change(screen.getByPlaceholderText(/minimal 6 karakter/i), {
        target: { value: "Password123!" },
      });
      fireEvent.change(screen.getByPlaceholderText(/ulangi password baru/i), {
        target: { value: "MismatchedPassword123!" },
      });

      fireEvent.click(screen.getByRole("button", { name: /buat akun admin/i }));

      await waitFor(() => {
        expect(screen.getByTestId("setup-error-alert").textContent).toMatch(
          /konfirmasi password tidak cocok/i
        );
      });
      expect(isSystemInitialized()).toBe(false);
    });
  });

  // ==========================================================================
  // Section 5: Programmatic Registration Blockage (signUp in AuthContext)
  // ==========================================================================
  describe("Adversarial Attack Vector 5: Programmatic Registration Blockage in AuthContext", () => {
    it("ATTACK 5.1: Direct invocation of auth.signUp() with external credentials is programmatically rejected", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signUp("external_attacker@domain.com", "AttackerPassword2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
    });

    it("ATTACK 5.2: Invocation of auth.signUp() with bootstrap credentials is programmatically rejected", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signUp("admin@spend.local", "SpendAdmin2026!");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
    });

    it("ATTACK 5.3: Invocation of auth.signUp() with empty strings is programmatically rejected", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signUp("", "");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
    });

    it("ATTACK 5.4: Invocation of auth.signUp() with allowPublicRegistration=false is rejected", async () => {
      let auth!: ReturnType<typeof useAuth>;
      function Consumer() {
        auth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Consumer />
        </AuthProvider>
      );

      const res = await auth.signUp("someone@domain.com", "Password123!", "Someone", {
        allowPublicRegistration: false,
      });
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
    });
  });
});
