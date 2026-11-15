import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { MembersPage, InviteUserDialog } from "@/features/members";
import * as usersApi from "../query/users";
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
  // SECTION 1: Users API Unit Tests
  // =========================================================================
  describe("R3 & R4: Users API Logic (src/lib/api/users.ts)", () => {
    it("getAuthorizedUsers returns all initial authorized members", async () => {
      const users = await usersApi.getAuthorizedUsers();
      expect(users.length).toBe(3);
      expect(users.find((u) => u.email === "dimas@spend.local")?.role).toBe("admin");
      expect(users.find((u) => u.email === "budi@spend.local")?.status).toBe("invited");
    });

    it("inviteUser rejects empty or whitespace-only email", async () => {
      const res1 = await usersApi.inviteUser("");
      expect(res1.error).not.toBeNull();
      expect(res1.error?.message).toContain("Email wajib diisi");

      const res2 = await usersApi.inviteUser("   ");
      expect(res2.error).not.toBeNull();
      expect(res2.error?.message).toContain("Email wajib diisi");
    });

    it("inviteUser rejects malformed email strings", async () => {
      const invalidEmails = [
        "plainaddress",
        "@missingusername.com",
        "username@",
        "user@domain",
        "user @domain.com",
      ];

      for (const email of invalidEmails) {
        const res = await usersApi.inviteUser(email);
        expect(res.error).not.toBeNull();
        expect(res.error?.message).toContain("Format email tidak valid");
      }
    });

    it("inviteUser rejects inviting an already active member", async () => {
      const res = await usersApi.inviteUser("dimas@spend.local");
      expect(res.error).not.toBeNull();
      expect(res.error?.message).toContain("sudah terdaftar dan aktif");
    });

    it("inviteUser rejects inviting a member with an existing pending invitation", async () => {
      const res = await usersApi.inviteUser("budi@spend.local");
      expect(res.error).not.toBeNull();
      expect(res.error?.message).toContain("sedang menunggu konfirmasi");
    });

    it("inviteUser successfully invites a new user with status 'invited' and custom role", async () => {
      const res = await usersApi.inviteUser("newadmin@spend.local", "admin");
      expect(res.error).toBeNull();
      expect(res.user).toBeDefined();
      expect(res.user?.email).toBe("newadmin@spend.local");
      expect(res.user?.role).toBe("admin");
      expect(res.user?.status).toBe("invited");
      expect(res.user?.invitedAt).toBeDefined();

      const usersAfter = await usersApi.getAuthorizedUsers();
      expect(usersAfter.length).toBe(4);
      expect(usersAfter.some((u) => u.email === "newadmin@spend.local")).toBe(true);
    });

    it("acceptInvitation transitions user status from 'invited' to 'active'", async () => {
      const acceptRes = await usersApi.acceptInvitation("budi@spend.local");
      expect(acceptRes.error).toBeNull();
      expect(acceptRes.user?.status).toBe("active");

      const users = await usersApi.getAuthorizedUsers();
      const budi = users.find((u) => u.email === "budi@spend.local");
      expect(budi?.status).toBe("active");
    });

    it("removeUser deletes the designated user from the authorized roster", async () => {
      const delRes = await usersApi.removeUser("usr-2");
      expect(delRes.error).toBeNull();

      const users = await usersApi.getAuthorizedUsers();
      expect(users.length).toBe(2);
      expect(users.some((u) => u.id === "usr-2")).toBe(false);
    });
  });

  // =========================================================================
  // SECTION 2: MembersPage Component Tests
  // =========================================================================
  describe("R3: MembersPage UI Rendering (src/pages/MembersPage.tsx)", () => {
    it("renders page title and summary statistics counters", async () => {
      renderWithProviders(<MembersPage />);

      expect(screen.getByTestId("members-page-title")).toBeDefined();
      expect(screen.getByText("Manajemen Anggota")).toBeDefined();

      await waitFor(() => {
        expect(screen.getByTestId("stat-total-members").textContent).toBe("3");
        expect(screen.getByTestId("stat-active-members").textContent).toBe("2");
        expect(screen.getByTestId("stat-invited-members").textContent).toBe("1");
      });
    });

    it("renders table with user name, email, avatar initials, role badge, and status badge", async () => {
      renderWithProviders(<MembersPage />);

      await waitFor(() => {
        expect(screen.getByTestId("user-row-dimas@spend.local")).toBeDefined();
        expect(screen.getByTestId("user-row-siti@spend.local")).toBeDefined();
        expect(screen.getByTestId("user-row-budi@spend.local")).toBeDefined();
      });

      // Role badges
      expect(screen.getByTestId("user-row-dimas@spend.local").querySelector("[data-slot='badge']")?.textContent).toContain("Admin");
      expect(screen.getByTestId("user-row-siti@spend.local").querySelector("[data-slot='badge']")?.textContent).toContain("Anggota");

      // Status badges
      const budiRow = screen.getByTestId("user-row-budi@spend.local");
      expect(budiRow.textContent).toContain("Diundang");

      const dimasRow = screen.getByTestId("user-row-dimas@spend.local");
      expect(dimasRow.textContent).toContain("Aktif");
    });

    it("filters members table by search input query", async () => {
      renderWithProviders(<MembersPage />);

      await waitFor(() => {
        expect(screen.getByTestId("user-row-dimas@spend.local")).toBeDefined();
      });

      const searchInput = screen.getByTestId("members-search-input");
      fireEvent.change(searchInput, { target: { value: "budi" } });

      await waitFor(() => {
        expect(screen.getByTestId("user-row-budi@spend.local")).toBeDefined();
        expect(screen.queryByTestId("user-row-dimas@spend.local")).toBeNull();
        expect(screen.queryByTestId("user-row-siti@spend.local")).toBeNull();
      });
    });

    it("filters members table by status tabs (Semua, Aktif, Diundang)", async () => {
      renderWithProviders(<MembersPage />);

      await waitFor(() => {
        expect(screen.getByTestId("user-row-budi@spend.local")).toBeDefined();
      });

      // Filter to only active members
      const activeFilterBtn = screen.getByTestId("filter-status-active");
      fireEvent.click(activeFilterBtn);

      await waitFor(() => {
        expect(screen.getByTestId("user-row-dimas@spend.local")).toBeDefined();
        expect(screen.getByTestId("user-row-siti@spend.local")).toBeDefined();
        expect(screen.queryByTestId("user-row-budi@spend.local")).toBeNull();
      });

      // Filter to only invited members
      const invitedFilterBtn = screen.getByTestId("filter-status-invited");
      fireEvent.click(invitedFilterBtn);

      await waitFor(() => {
        expect(screen.getByTestId("user-row-budi@spend.local")).toBeDefined();
        expect(screen.queryByTestId("user-row-dimas@spend.local")).toBeNull();
        expect(screen.queryByTestId("user-row-siti@spend.local")).toBeNull();
      });
    });

    it("triggers InviteUserDialog when 'Undang Pengguna' button is clicked", async () => {
      renderWithProviders(<MembersPage />);

      const inviteBtn = screen.getByTestId("open-invite-dialog-button");
      fireEvent.click(inviteBtn);

      await waitFor(() => {
        expect(screen.getByTestId("invite-email-input")).toBeDefined();
        expect(screen.getByText("Undang Pengguna Baru")).toBeDefined();
      });
    });
  });

  // =========================================================================
  // SECTION 3: InviteUserDialog Component Tests
  // =========================================================================
  describe("R4: InviteUserDialog Interaction (src/components/users/InviteUserDialog.tsx)", () => {
    it("disables submit button when email field is empty or invalid", () => {
      let open = true;
      renderWithProviders(
        <InviteUserDialog open={open} onOpenChange={(val) => { open = val; }} />
      );

      const submitBtn = screen.getByTestId("submit-invite-button");
      expect(submitBtn.hasAttribute("disabled")).toBe(true);

      const emailInput = screen.getByTestId("invite-email-input");
      fireEvent.change(emailInput, { target: { value: "invalid-email" } });
      expect(submitBtn.hasAttribute("disabled")).toBe(true);

      fireEvent.change(emailInput, { target: { value: "valid@spend.local" } });
      expect(submitBtn.hasAttribute("disabled")).toBe(false);
    });

    it("allows switching roles between Anggota and Admin", () => {
      renderWithProviders(
        <InviteUserDialog open={true} onOpenChange={() => {}} />
      );

      const adminBtn = screen.getByTestId("role-admin-button");
      fireEvent.click(adminBtn);
      expect(adminBtn.className).toContain("border-primary");

      const memberBtn = screen.getByTestId("role-member-button");
      fireEvent.click(memberBtn);
      expect(memberBtn.className).toContain("border-primary");

    });

    it("displays error message when inviting an existing active user", async () => {
      renderWithProviders(
        <InviteUserDialog open={true} onOpenChange={() => {}} />
      );

      const emailInput = screen.getByTestId("invite-email-input");
      fireEvent.change(emailInput, { target: { value: "dimas@spend.local" } });

      const submitBtn = screen.getByTestId("submit-invite-button");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        const errorEl = screen.getByTestId("invite-error-message");
        expect(errorEl.textContent).toContain("sudah terdaftar dan aktif");
      });
    });

    it("submits invitation successfully and calls onSuccess callback", async () => {
      let callbackInvoked = false;
      renderWithProviders(
        <InviteUserDialog
          open={true}
          onOpenChange={() => {}}
          onSuccess={() => {
            callbackInvoked = true;
          }}
        />
      );

      const emailInput = screen.getByTestId("invite-email-input");
      fireEvent.change(emailInput, { target: { value: "colleague@spend.local" } });

      const submitBtn = screen.getByTestId("submit-invite-button");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByTestId("invite-success-feedback")).toBeDefined();
        expect(callbackInvoked).toBe(true);
      }, { timeout: 4000 });
    });
  });

});
