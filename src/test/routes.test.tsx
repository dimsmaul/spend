import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { ProtectedRoute } from "@/features/auth";
import { AppRoutes } from "@/App";
import { AppLayout } from "@/components/layout/AppLayout";
import { sanitizeRedirectPath } from "@/lib/utils";
import fs from "node:fs";
import path from "node:path";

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

const mockUser: User = {
  id: "test-user-id-123",
  app_metadata: {},
  user_metadata: { name: "Test User" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "tester@example.com",
};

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
          {ui}
          <LocationDisplay />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("ProtectedRoute component", () => {
  beforeEach(() => {
    cleanup();
  });

  it("redirects unauthenticated user to /login and saves current location in state.from", () => {
    renderWithAuth(
      <Routes>
        <Route
          path="/secret"
          element={
            <ProtectedRoute>
              <div>Secret Content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>,
      { user: null, isLoading: false },
      ["/secret"]
    );

    expect(screen.queryByText("Secret Content")).toBeNull();
    expect(screen.getByText("Login Page")).toBeDefined();
    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");

    const state = JSON.parse(screen.getByTestId("location-state").textContent || "{}");
    expect(state.from.pathname).toBe("/secret");
  });

  it("shows loading indicator and does NOT redirect when isLoading is true", () => {
    renderWithAuth(
      <Routes>
        <Route
          path="/secret"
          element={
            <ProtectedRoute>
              <div>Secret Content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>,
      { user: null, isLoading: true },
      ["/secret"]
    );

    expect(screen.getByTestId("auth-loading")).toBeDefined();
    expect(screen.queryByText("Secret Content")).toBeNull();
    expect(screen.queryByText("Login Page")).toBeNull();
    expect(screen.getByTestId("location-pathname").textContent).toBe("/secret");
  });

  it("renders protected content when user is authenticated", () => {
    renderWithAuth(
      <Routes>
        <Route
          path="/secret"
          element={
            <ProtectedRoute>
              <div>Secret Content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>,
      { user: mockUser, isLoading: false },
      ["/secret"]
    );

    expect(screen.getByText("Secret Content")).toBeDefined();
    expect(screen.queryByText("Login Page")).toBeNull();
    expect(screen.getByTestId("location-pathname").textContent).toBe("/secret");
  });
});

describe("AppRoutes - Route Protection & Redirection", () => {
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  const privateRoutes = [
    { name: "Dashboard", path: "/" },
    { name: "Budget", path: "/budget" },
    { name: "Transactions", path: "/transactions" },
    { name: "Calendar", path: "/calendar" },
    { name: "Wallets", path: "/wallets" },
    { name: "Debts", path: "/debts" },
    { name: "Goals", path: "/goals" },
    { name: "Recurring", path: "/recurring" },
    { name: "Reports", path: "/reports" },
    { name: "Inbox", path: "/inbox" },
    { name: "Advisor", path: "/advisor" },
    { name: "Members", path: "/members" },
    { name: "Users", path: "/users" },
    { name: "Profile", path: "/profile" },
    { name: "Settings", path: "/settings" },
  ];


  for (const route of privateRoutes) {
    it(`blocks unauthenticated access to ${route.name} (${route.path}) and redirects to /login`, () => {
      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, [route.path]);

      expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
      const state = JSON.parse(screen.getByTestId("location-state").textContent || "{}");
      expect(state.from.pathname).toBe(route.path);
    });
  }

  it("redirects unknown routes to / which subsequently redirects unauthenticated users to /login", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/non-existent-page"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
  });

  it("redirects removed /investments route to fallback / which subsequently redirects unauthenticated users to /login", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/investments"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
  });

  it("allows unauthenticated access to /login without redirection", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/login"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
  });

  it("redirects unauthenticated access from /register to /login and blocks registration", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/register"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    expect(screen.queryByRole("tab", { name: /daftar akun/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
    expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
  });

  it("redirects unauthenticated access from /signup to /login and blocks registration", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/signup"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    expect(screen.queryByRole("tab", { name: /daftar akun/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /buat akun baru/i })).toBeNull();
    expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
  });

  it("allows unauthenticated access to /auth/callback without redirection", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/auth/callback"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/auth/callback");
    expect(screen.getByTestId("auth-callback-loading")).toBeDefined();
  });

  it("allows unauthenticated access to /auth/confirm without redirection", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/auth/confirm"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/auth/confirm");
    expect(screen.getByTestId("auth-callback-loading")).toBeDefined();
  });

  it("displays error message on /auth/callback when error query parameter is present", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, [
      "/auth/callback?error=access_denied&error_description=Link+konfirmasi+kadaluarsa",
    ]);

    expect(screen.getByText("Verifikasi Gagal")).toBeDefined();
    expect(screen.getByText("Link konfirmasi kadaluarsa")).toBeDefined();
  });

  it("shows loading indicator on /login when auth is loading to prevent UI flicker", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: true }, ["/login"]);

    expect(screen.getByTestId("auth-loading")).toBeDefined();
    expect(screen.queryByRole("button", { name: /masuk ke akun/i })).toBeNull();
  });

  it("preserves search query parameters and hash on route redirection and redirects back", () => {
    // 1. Unauthenticated request to /transactions?action=scan#camera
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, [
      "/transactions?action=scan#camera",
    ]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    const state = JSON.parse(screen.getByTestId("location-state").textContent || "{}");
    expect(state.from.pathname).toBe("/transactions");
    expect(state.from.search).toBe("?action=scan");
    expect(state.from.hash).toBe("#camera");

    // 2. Authenticated user arriving at /login with that state gets redirected to full target URL
    cleanup();
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      [
        {
          pathname: "/login",
          state: {
            from: {
              pathname: "/transactions",
              search: "?action=scan",
              hash: "#camera",
            },
          },
        } as any,
      ]
    );

    expect(screen.getByTestId("location-pathname").textContent).toBe("/transactions");
  });

  it("safely redirects to / instead of looping if state.from points to an auth route", () => {
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      [
        {
          pathname: "/login",
          state: {
            from: {
              pathname: "/login",
              search: "",
              hash: "",
            },
          },
        } as any,
      ]
    );

    expect(screen.getByTestId("location-pathname").textContent).toBe("/");
  });

  it("allows authenticated user to access / without being redirected to /login", () => {
    renderWithAuth(<AppRoutes />, { user: mockUser, isLoading: false }, ["/"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/");
  });

  it("redirects authenticated user visiting removed /investments route to fallback /", () => {
    renderWithAuth(<AppRoutes />, { user: mockUser, isLoading: false }, ["/investments"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/");
  });

  it("redirects authenticated user away from /login back to /", () => {
    renderWithAuth(<AppRoutes />, { user: mockUser, isLoading: false }, ["/login"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/");
  });

  it("supports query parameter redirection (?from=/wallets) upon authentication", () => {
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      ["/login?from=/wallets"]
    );

    expect(screen.getByTestId("location-pathname").textContent).toBe("/wallets");
  });

  it("blocks open redirect attempts via protocol-relative URLs or external schemes", () => {
    // 1. External URL in state
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      [
        {
          pathname: "/login",
          state: { from: "https://evil.com" },
        } as any,
      ]
    );
    expect(screen.getByTestId("location-pathname").textContent).toBe("/");

    // 2. Protocol-relative URL in query string
    cleanup();
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      ["/login?from=//attacker.com"]
    );
    expect(screen.getByTestId("location-pathname").textContent).toBe("/");

    // 3. Backslash evasion in query string
    cleanup();
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      ["/login?from=/\\evil.com"]
    );
    expect(screen.getByTestId("location-pathname").textContent).toBe("/");
  });

  it("verifies absence of registration tabs on AuthPage and dedicated login UI", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/login"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    expect(screen.queryByRole("tab", { name: /daftar akun/i })).toBeNull();
    expect(screen.queryByRole("tab", { name: /masuk/i })).toBeNull();
    expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
  });

  it("preserves query parameters when redirecting from /register to /login", () => {
    renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/register?from=/wallets"]);

    expect(screen.getByTestId("location-pathname").textContent).toBe("/login");
    expect(screen.getByTestId("location-search").textContent).toBe("?from=/wallets");
    expect(screen.queryByRole("tab", { name: /daftar akun/i })).toBeNull();
    expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
  });

  it("parses and displays errors provided in the URL hash on /auth/callback", () => {
    // Simulate window.location.hash with Supabase OAuth/magic link error
    const originalHash = window.location.hash;
    try {
      window.location.hash = "#error=access_denied&error_description=Tautan+konfirmasi+kadaluarsa";

      renderWithAuth(<AppRoutes />, { user: null, isLoading: false }, ["/auth/callback"]);

      expect(screen.getByText("Verifikasi Gagal")).toBeDefined();
      expect(screen.getByText("Tautan konfirmasi kadaluarsa")).toBeDefined();
    } finally {
      window.location.hash = originalHash;
    }
  });

  it("redirects authenticated user to next parameter on /auth/callback", () => {
    renderWithAuth(
      <AppRoutes />,
      { user: mockUser, isLoading: false },
      ["/auth/callback?next=/goals"]
    );

    expect(screen.getByTestId("location-pathname").textContent).toBe("/goals");
  });
});

describe("sanitizeRedirectPath utility", () => {
  it("allows safe internal paths", () => {
    expect(sanitizeRedirectPath("/budget")).toBe("/budget");
    expect(sanitizeRedirectPath("/transactions?action=scan#camera")).toBe(
      "/transactions?action=scan#camera"
    );
    expect(
      sanitizeRedirectPath({
        pathname: "/debts",
        search: "?filter=unpaid",
        hash: "",
      })
    ).toBe("/debts?filter=unpaid");
  });

  it("rejects open redirects, protocol-relative, and traversal attempts", () => {
    expect(sanitizeRedirectPath(null)).toBe("/");
    expect(sanitizeRedirectPath(undefined)).toBe("/");
    expect(sanitizeRedirectPath("")).toBe("/");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/");
    expect(sanitizeRedirectPath("http://evil.com/page")).toBe("/");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/");
    expect(sanitizeRedirectPath("///evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/../etc/passwd")).toBe("/");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(sanitizeRedirectPath("/%2f%2fevil.com")).toBe("/");
    expect(sanitizeRedirectPath("/%5c%5cevil.com")).toBe("/");
    expect(sanitizeRedirectPath("/%2e%2e/passwd")).toBe("/");
    expect(sanitizeRedirectPath("/ //evil.com")).toBe("/");
    expect(sanitizeRedirectPath("/\t//evil.com")).toBe("/");
    expect(sanitizeRedirectPath(["/evil"])).toBe("/");
  });

  it("rejects cyclical redirects back to auth routes (including case variations and trailing slashes)", () => {
    expect(sanitizeRedirectPath("/login")).toBe("/");
    expect(sanitizeRedirectPath("/login/")).toBe("/");
    expect(sanitizeRedirectPath("/Login")).toBe("/");
    expect(sanitizeRedirectPath("/LOGIN/")).toBe("/");
    expect(sanitizeRedirectPath("/login?from=/budget")).toBe("/");
    expect(sanitizeRedirectPath("/register")).toBe("/");
    expect(sanitizeRedirectPath("/register/")).toBe("/");
    expect(sanitizeRedirectPath("/Register")).toBe("/");
    expect(sanitizeRedirectPath("/REGISTER/")).toBe("/");
    expect(sanitizeRedirectPath("/signup")).toBe("/");
    expect(sanitizeRedirectPath("/signup/")).toBe("/");
    expect(sanitizeRedirectPath("/Signup")).toBe("/");
    expect(sanitizeRedirectPath("/auth")).toBe("/");
    expect(sanitizeRedirectPath("/auth/callback")).toBe("/");
    expect(sanitizeRedirectPath("/Auth/Callback")).toBe("/");
    expect(sanitizeRedirectPath("/AUTH/CALLBACK/")).toBe("/");
    expect(sanitizeRedirectPath("/auth/confirm?code=123")).toBe("/");
  });
});

describe("App Layout & Branding Requirements", () => {
  beforeEach(() => {
    cleanup();
  });

  it("index.html title strictly displays 'Spend' and does not contain 'by Budggt'", () => {
    const indexPath = path.resolve(__dirname, "../../index.html");
    const html = fs.readFileSync(indexPath, "utf-8");
    const titleMatch = html.match(/<title>(.*?)<\/title>/);

    expect(titleMatch).not.toBeNull();
    const title = titleMatch ? titleMatch[1] : "";
    expect(title).toBe("Spend");
    expect(html.toLowerCase().includes("by budggt")).toBe(false);
  });

  it("AppLayout header displays brand 'Spend'", () => {
    renderWithAuth(
      <AppLayout>
        <div>Content</div>
      </AppLayout>,
      { user: null, isLoading: false },
      ["/login"]
    );

    expect(screen.getByText("Spend")).toBeDefined();
    expect(screen.queryByText(/by Budggt/i)).toBeNull();
  });

  it("hides private navigation links in AppLayout when unauthenticated", () => {
    renderWithAuth(
      <AppLayout>
        <div>Content</div>
      </AppLayout>,
      { user: null, isLoading: false },
      ["/login"]
    );

    // Private nav links should not be visible in header/bottom nav
    expect(screen.queryByText("Dashboard")).toBeNull();
    expect(screen.queryByText("Budget")).toBeNull();
    expect(screen.queryByText("Transaksi")).toBeNull();
    expect(screen.queryByText("Tambah Transaksi")).toBeNull();
  });

  it("shows navigation links in AppLayout when authenticated and strictly excludes investments", () => {
    const { container } = renderWithAuth(
      <AppLayout>
        <div>Content</div>
      </AppLayout>,
      { user: mockUser, isLoading: false },
      ["/"]
    );

    expect(screen.getAllByText("Dashboard").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Budget").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Transaksi").length).toBeGreaterThan(0);

    const allLinks = Array.from(container.querySelectorAll("a"));
    const allHrefs = allLinks.map((a) => a.getAttribute("href"));
    const allLabels = allLinks.map((a) => a.textContent?.trim());

    expect(allHrefs).not.toContain("/investments");
    expect(allLabels).not.toContain("Investasi");
    expect(allLabels).not.toContain("Investments");
  });
});
