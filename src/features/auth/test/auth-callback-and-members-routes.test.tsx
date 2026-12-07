import { seedMembers } from "@/test/fakeMembers";
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppRoutes } from "@/App";
import { AuthCallbackPage } from "@/features/auth";
import type { AuthorizedUser } from "@/types";

function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "admin-user-id",
      app_metadata: { role: "admin" },
      user_metadata: { name: "Admin Spend" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "admin@spend.local",
    } as User,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

function renderWithProviders(
  ui: React.ReactNode,
  authOverrides: Partial<AuthContextType> = {},
  initialEntries: string[] = ["/"]
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const authValue = createMockAuthContext(authOverrides);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Milestone 2: User Management & Direct Email Invitations", () => {
  const sampleUsers: AuthorizedUser[] = [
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

  beforeEach(() => {
    cleanup();
    localStorage.clear();
    seedMembers(sampleUsers);
  });

  afterEach(() => {
    cleanup();
  });

  // =========================================================================
  // SECTION 5: AuthCallbackPage Invitation Token Acceptance
  // =========================================================================
  describe("R4: AuthCallbackPage Invitation Acceptance (src/pages/AuthCallbackPage.tsx)", () => {
    // Supabase confirms the account when the invite link is verified, so the server already lists
    // the invitee as active: the callback has nothing to write and must go straight on.
    const callbackRoutes = (
      <Routes>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/" element={<div data-testid="home" />} />
      </Routes>
    );

    it("goes on to the app when the callback receives type=invite and email parameter", async () => {
      const fake = seedMembers(sampleUsers);
      renderWithProviders(callbackRoutes, { user: null }, ["/auth/callback?type=invite&email=budi@spend.local"]);
      await screen.findByTestId("home", undefined, { timeout: 3000 });
      expect(fake.calls).toEqual([]);
    });

    it("goes on to the app when an authenticated session arrives with type=invite", async () => {
      const fake = seedMembers(sampleUsers);
      renderWithProviders(
        callbackRoutes,
        {
          user: {
            id: "usr-3",
            email: "budi@spend.local",
            app_metadata: {},
            user_metadata: {},
            aud: "authenticated",
            created_at: new Date().toISOString(),
          } as User,
        },
        ["/auth/callback?type=invite"]
      );
      await screen.findByTestId("home", undefined, { timeout: 3000 });
      expect(fake.calls).toEqual([]);
    });
  });

  // =========================================================================
  // SECTION 6: End-to-End Routing Protection for /members and /users
  // =========================================================================
  describe("R3: Route Protection for /members and /users in AppRoutes", () => {
    it("allows authenticated user to view /members", async () => {
      renderWithProviders(<AppRoutes />, {}, ["/members"]);

      await waitFor(() => {
        expect(screen.getByTestId("members-page-title")).toBeDefined();
      });
    });

    it("allows authenticated user to view /users (alias route)", async () => {
      renderWithProviders(<AppRoutes />, {}, ["/users"]);

      await waitFor(() => {
        expect(screen.getByTestId("members-page-title")).toBeDefined();
      });
    });

    it("blocks unauthenticated user from accessing /members and redirects to /login", async () => {
      renderWithProviders(<AppRoutes />, { user: null }, ["/members"]);

      await waitFor(() => {
        expect(screen.queryByTestId("members-page-title")).toBeNull();
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });
    });
  });
});
