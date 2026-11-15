import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { ProfilePage } from "@/features/profile";
import * as usersApi from "@/features/members/query/users";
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
    usersApi.resetUsersStore(sampleUsers);
  });

  afterEach(() => {
    cleanup();
  });

  // =========================================================================
  // SECTION 4: ProfilePage Integration
  // =========================================================================
  describe("R3: ProfilePage User Management Integration (src/pages/ProfilePage.tsx)", () => {
    it("renders 'Manajemen Anggota & Akses' card with member statistics", async () => {
      renderWithProviders(<ProfilePage />);

      await waitFor(() => {
        expect(screen.getByTestId("members-management-card")).toBeDefined();
        expect(screen.getByTestId("profile-stat-total").textContent).toBe("3");
        expect(screen.getByTestId("profile-stat-active").textContent).toBe("2");
        expect(screen.getByTestId("profile-stat-invited").textContent).toBe("1");
      });
    });

    it("opens invite dialog when 'Undang Pengguna' button in ProfilePage is clicked", async () => {
      renderWithProviders(<ProfilePage />);

      const inviteBtn = screen.getByTestId("profile-invite-user-button");
      fireEvent.click(inviteBtn);

      await waitFor(() => {
        expect(screen.getByTestId("invite-email-input")).toBeDefined();
      });
    });
  });
});
