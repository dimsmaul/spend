import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { SetupPage } from "@/features/auth";

// Helper component to inspect current location
function LocationDisplay() {
  const location = useLocation();
  return (
    <div>
      <div data-testid="location-pathname">{location.pathname}</div>
      <div data-testid="location-search">{location.search}</div>
      <div data-testid="location-state">{JSON.stringify(location.state)}</div>
    </div>
  );
}

function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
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

function renderWithAuth(
  ui: React.ReactNode,
  authValues: Partial<AuthContextType> = {},
  initialEntries: string[] = ["/"]
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  const authContextValue = createMockAuthContext(authValues);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authContextValue}>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationDisplay />
          {ui}
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Milestone 1: Public Registration Restriction & One-Time Bootstrap Setup", () => {
  beforeEach(() => {
    cleanup();
    resetBootstrapState();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  describe("R1: Public Self-Registration Restriction", () => {
    it("AuthPage renders exclusively the login form with invite-only description", () => {
      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/login"]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      expect(screen.queryByRole("tab", { name: /daftar akun/i })).toBeNull();
      expect(screen.queryByRole("tab", { name: /masuk/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      expect(
        screen.getByText(/akses aplikasi berbasis undangan/i)
      ).toBeDefined();
    });

    it("Direct navigation to /register is redirected to /login", () => {
      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/register"]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
    });

    it("Direct navigation to /signup is redirected to /login", () => {
      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/signup"]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
    });

    it("Navigation to /register?from=/budget preserves query redirect parameters", () => {
      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, [
        "/register?from=/budget",
      ]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      expect(screen.getByTestId("location-search").textContent).toBe("?from=/budget");
    });
  });

  describe("R2: Bootstrap Credential Verification & State Tracking", () => {
    it("identifies valid bootstrap credentials matching .env configuration", () => {
      const creds = getBootstrapCredentials();
      expect(creds.email).toBe("admin@spend.local");
      expect(creds.password).toBe("SpendAdmin2026!");

      expect(isBootstrapCredential(creds.email, creds.password)).toBe(true);
      expect(isBootstrapCredential("ADMIN@SPEND.LOCAL", creds.password)).toBe(true);
    });

    it("rejects invalid bootstrap credentials", () => {
      expect(isBootstrapCredential("wrong@spend.local", "SpendAdmin2026!")).toBe(false);
      expect(isBootstrapCredential("admin@spend.local", "wrongpassword")).toBe(false);
      expect(isBootstrapCredential("", "")).toBe(false);
    });

    it("tracks uninitialized vs initialized system state correctly", () => {
      expect(isSystemInitialized()).toBe(false);

      markSystemInitialized();
      expect(isSystemInitialized()).toBe(true);
      expect(localStorage.getItem("spend_system_initialized")).toBe("true");
      expect(localStorage.getItem("spend_bootstrap_disabled")).toBe("true");
    });

    it("createPermanentAdmin creates an admin account and permanently initializes system", async () => {
      const result = await createPermanentAdmin({
        name: "Admin Spend",
        email: "permanent@spend.local",
        password: "SuperSecret2026!",
      });

      expect(result.error).toBeNull();
      expect(result.user).toBeDefined();
      expect(result.user.email).toBe("permanent@spend.local");
      expect(isSystemInitialized()).toBe(true);
      expect(localStorage.getItem("spend_system_initialized")).toBe("true");

      const savedUsers = JSON.parse(localStorage.getItem("spend_users") || "[]");
      expect(savedUsers.length).toBeGreaterThan(0);
      expect(savedUsers[0].email).toBe("permanent@spend.local");
      expect(savedUsers[0].role).toBe("admin");
    });

    it("createPermanentAdmin rejects invalid inputs", async () => {
      const resShort = await createPermanentAdmin({
        name: "Admin",
        email: "admin@test.com",
        password: "123",
      });
      expect(resShort.error).toBeDefined();
      expect(resShort.error?.message).toMatch(/password minimal/i);

      const resBadEmail = await createPermanentAdmin({
        name: "Admin",
        email: "bademail",
        password: "password123",
      });
      expect(resBadEmail.error).toBeDefined();
      expect(resBadEmail.error?.message).toMatch(/format email tidak valid/i);
    });
  });

  describe("R2: Bootstrap Session Lockdown & Setup Flow", () => {
    it("locks bootstrap sessions away from standard protected routes to /setup", () => {
      const bootstrapUser: any = {
        id: "bootstrap-session",
        email: "admin@spend.local",
        user_metadata: { is_bootstrap: true },
      };

      // Attempting to visit /budget should force redirect to /setup
      renderWithAuth(<AppRoutes />, { user: bootstrapUser, isLoading: false }, [
        "/budget",
      ]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/setup");
      expect(screen.getByText(/inisialisasi sistem spend/i)).toBeDefined();
    });

    it("allows bootstrap user to view and interact with /setup", () => {
      const bootstrapUser: any = {
        id: "bootstrap-session",
        email: "admin@spend.local",
        user_metadata: { is_bootstrap: true },
      };

      renderWithAuth(<AppRoutes />, { user: bootstrapUser, isLoading: false }, [
        "/setup",
      ]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/setup");
      expect(screen.getByText(/sesi bootstrap aktif/i)).toBeDefined();
      expect(screen.getByRole("button", { name: /buat akun admin/i })).toBeDefined();
    });

    it("validates password match on SetupPage before submitting", async () => {
      const bootstrapUser: any = {
        id: "bootstrap-session",
        email: "admin@spend.local",
        user_metadata: { is_bootstrap: true },
      };

      renderWithAuth(<SetupPage />, { user: bootstrapUser, isLoading: false }, [
        "/setup",
      ]);

      fireEvent.change(
        screen.getByPlaceholderText(/contoh: dimas maulana/i),
        { target: { value: "Dimas Admin" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/admin@domain.com/i),
        { target: { value: "dimas@spend.local" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/minimal 6 karakter/i),
        { target: { value: "password123" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/ulangi password baru/i),
        { target: { value: "differentpassword" } }
      );

      fireEvent.click(
        screen.getByRole("button", { name: /buat akun admin/i })
      );

      await waitFor(() => {
        expect(screen.getByTestId("setup-error-alert").textContent).toMatch(
          /konfirmasi password tidak cocok/i
        );
      });
    });

    it("prevents unauthenticated or non-bootstrap users from accessing /setup if already initialized", () => {
      markSystemInitialized();

      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/setup"]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    });

    it("AuthContext: signIn handles bootstrap credentials and rejects after initialization", async () => {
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

      // Uninitialized: bootstrap credentials succeed
      const loginRes = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(loginRes.error).toBeNull();
      expect(loginRes.isBootstrap).toBe(true);

      // Once system is marked initialized: bootstrap credentials rejected
      markSystemInitialized();
      const loginRes2 = await auth.signIn("admin@spend.local", "SpendAdmin2026!");
      expect(loginRes2.error).toBeDefined();
      expect(loginRes2.error?.message).toMatch(/kredensial bootstrap sudah dinonaktifkan/i);
    });

    it("AuthContext: signUp rejects direct public registrations", async () => {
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

      const res = await auth.signUp("someone@domain.com", "password123");
      expect(res.error).toBeDefined();
      expect(res.error?.message).toMatch(/pendaftaran publik dinonaktifkan/i);
    });

    it("AuthPage: submitting bootstrap credentials navigates directly to /setup", async () => {
      render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <AuthProvider>
            <MemoryRouter initialEntries={["/login"]}>
              <LocationDisplay />
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      );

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
        expect(screen.getByTestId("location-pathname").textContent).toBe("/setup");
      });
    });
  });
});
