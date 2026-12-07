import { seedMembers } from "@/test/fakeMembers";
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { type AuthorizedUser } from "@/features/members/query/users";
import { AppRoutes } from "@/App";

// ============================================================================
// Test Harness & Fixtures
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

const mockNormalAdminUser: User = {
  id: "usr-admin-test",
  app_metadata: { role: "admin" },
  user_metadata: { name: "Admin Spend" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "admin@spend.local",
} as User;

const mockBootstrapSessionUser: User = {
  id: "bootstrap-session-id",
  app_metadata: { role: "bootstrap_admin" },
  user_metadata: { is_bootstrap: true },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "bootstrap@spend.local",
} as User;

function renderWithApp(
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

// ============================================================================
// Adversarial Verification Suite: R3 & R4
// ============================================================================

describe("Adversarial Verification Suite: User Management & Invitations (R3, R4)", () => {
  const initialFixture: AuthorizedUser[] = [
    {
      id: "usr-admin-1",
      name: "Dimas Maulana",
      email: "admin@spend.local",
      role: "admin",
      status: "active",
      createdAt: "2026-11-01T00:00:00.000Z",
    },
    {
      id: "usr-pending-1",
      name: "Pending Member",
      email: "pending@spend.local",
      role: "member",
      status: "invited",
      invitedAt: "2026-11-08T12:00:00.000Z",
      createdAt: "2026-11-08T12:00:00.000Z",
    },
  ];

  beforeEach(() => {
    cleanup();
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
    seedMembers(initialFixture);
  });

  afterEach(() => {
    cleanup();
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 4: Unauthenticated Route Penetration & Route Protection
  // --------------------------------------------------------------------------
  describe("Challenge 4: Unauthenticated Route Penetration & Route Protection", () => {
    it("redirects unauthenticated visitor from /members to /login with state.from preserved", () => {
      renderWithApp(["/members"], { user: null });

      const locPathname = screen.getByTestId("loc-pathname");
      expect(locPathname.textContent).toBe("/login");

      const locState = screen.getByTestId("loc-state");
      const stateObj = JSON.parse(locState.textContent || "{}");
      expect(stateObj.from).toBeDefined();
      expect(stateObj.from.pathname).toBe("/members");

      // Verify sensitive member content is NOT leaked
      expect(screen.queryByTestId("members-page-title")).toBeNull();
      expect(screen.queryByTestId("stat-total-members")).toBeNull();
    });

    it("redirects unauthenticated visitor from /users alias route to /login with state.from preserved", () => {
      renderWithApp(["/users"], { user: null });

      const locPathname = screen.getByTestId("loc-pathname");
      expect(locPathname.textContent).toBe("/login");

      const locState = screen.getByTestId("loc-state");
      const stateObj = JSON.parse(locState.textContent || "{}");
      expect(stateObj.from).toBeDefined();
      expect(stateObj.from.pathname).toBe("/users");

      expect(screen.queryByTestId("members-page-title")).toBeNull();
    });

    it("preserves query parameters across unauthenticated redirection", () => {
      renderWithApp(["/members?filter=active&sort=desc"], { user: null });

      const locPathname = screen.getByTestId("loc-pathname");
      expect(locPathname.textContent).toBe("/login");

      const locState = screen.getByTestId("loc-state");
      const stateObj = JSON.parse(locState.textContent || "{}");
      expect(stateObj.from).toBeDefined();
      expect(stateObj.from.pathname).toBe("/members");
      expect(stateObj.from.search).toBe("?filter=active&sort=desc");
    });

    it("intercepts bootstrap session navigating to /members and locks to /setup", () => {
      renderWithApp(["/members"], { user: mockBootstrapSessionUser });

      // ProtectedRoute checks is_bootstrap and redirects to /setup
      const locPathname = screen.getByTestId("loc-pathname");
      expect(locPathname.textContent).toBe("/setup");

      // Ensure members data was never rendered
      expect(screen.queryByTestId("members-page-title")).toBeNull();
    });

    it("intercepts bootstrap session navigating to /users and locks to /setup", () => {
      renderWithApp(["/users"], { user: mockBootstrapSessionUser });

      const locPathname = screen.getByTestId("loc-pathname");
      expect(locPathname.textContent).toBe("/setup");
      expect(screen.queryByTestId("members-page-title")).toBeNull();
    });

    it("allows authenticated standard user to view /members and /users", () => {
      const { unmount } = renderWithApp(["/members"], { user: mockNormalAdminUser });
      expect(screen.getByTestId("members-page-title")).toBeDefined();
      expect(screen.getByText("Manajemen Anggota")).toBeDefined();
      unmount();

      renderWithApp(["/users"], { user: mockNormalAdminUser });
      expect(screen.getByTestId("members-page-title")).toBeDefined();
    });
  });
});
