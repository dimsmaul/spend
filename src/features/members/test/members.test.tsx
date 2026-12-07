import { seedMembers } from "@/test/fakeMembers";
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
    seedMembers(sampleUsers);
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

    it("inviteUser rejects empty or whitespace-only email without calling the server", async () => {
      const fake = seedMembers(sampleUsers);
      for (const email of ["", "   "]) {
        const res = await usersApi.inviteUser(email);
        expect(res.error?.message).toBe("members.emailRequired");
      }
      expect(fake.calls).toEqual([]);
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
        expect(res.error?.message).toBe("members.emailInvalid");
      }
    });

    it("inviteUser surfaces the server's email_taken for an active or a pending member", async () => {
      for (const email of ["dimas@spend.local", "budi@spend.local"]) {
        const res = await usersApi.inviteUser(email);
        expect(res.error?.message).toBe("members.errors.email_taken");
      }
      expect(await usersApi.getAuthorizedUsers()).toHaveLength(3);
    });

    it("inviteUser sends {action, email, name} to the members function and the invitee is listed", async () => {
      const fake = seedMembers(sampleUsers);
      const res = await usersApi.inviteUser(" NewAdmin@spend.local ", "admin");
      expect(res.error).toBeNull();
      expect(fake.invoke.mock.calls[0][0]).toBe("members");
      expect(fake.calls).toEqual([{ action: "invite", email: "newadmin@spend.local", name: "newadmin" }]);

      const added = (await usersApi.getAuthorizedUsers()).find((u) => u.email === "newadmin@spend.local");
      expect(added).toMatchObject({ status: "invited", role: "admin" });
    });

    it("inviteUser returns the function's error code and adds nobody", async () => {
      const fake = seedMembers(sampleUsers);
      fake.failNext(400, "email_not_authorized");
      const res = await usersApi.inviteUser("someone@spend.local");
      expect(res.error?.message).toBe("members.errors.email_not_authorized");
      expect(res.user).toBeUndefined();
      expect(await usersApi.getAuthorizedUsers()).toHaveLength(3);
    });

    it("a missing function reads as not_deployed; an unknown code as failed", async () => {
      const fake = seedMembers(sampleUsers);
      fake.failNext(404, "anything");
      expect((await usersApi.inviteUser("a@spend.local")).error?.message).toBe("members.errors.not_deployed");
      // the function itself answers 404 when the account is gone
      fake.failNext(404, "not_found");
      expect((await usersApi.resendInvitation("budi@spend.local")).error?.message).toBe("members.errors.not_found");
      fake.failNext(500, "boom");
      await expect(usersApi.getAuthorizedUsers()).rejects.toThrow("members.errors.failed");
    });

    it("an invitee shows as active once the server has their account confirmed", async () => {
      const fake = seedMembers(sampleUsers);
      expect((await usersApi.acceptInvitation("budi@spend.local")).error).toBeNull();
      fake.confirm("budi@spend.local");
      const budi = (await usersApi.getAuthorizedUsers()).find((u) => u.email === "budi@spend.local");
      expect(budi?.status).toBe("active");
    });

    it("removeUser deletes the designated user from the authorized roster", async () => {
      const delRes = await usersApi.removeUser("usr-2");
      expect(delRes.error).toBeNull();

      const users = await usersApi.getAuthorizedUsers();
      expect(users.length).toBe(2);
      expect(users.some((u) => u.id === "usr-2")).toBe(false);
    });

    it("resendInvitation sends {action: resend, id}; the server refuses an accepted one", async () => {
      const fake = seedMembers(sampleUsers);
      expect((await usersApi.resendInvitation("budi@spend.local")).error).toBeNull();
      expect(fake.calls.at(-1)).toEqual({ action: "resend", id: "usr-3" });
      expect((await usersApi.resendInvitation("usr-2")).error?.message).toBe("members.errors.already_active");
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
        expect(errorEl.textContent).toContain("Email itu sudah punya akun.");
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
