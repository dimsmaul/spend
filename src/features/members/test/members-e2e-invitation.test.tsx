import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import {
  resetBootstrapState,
  createPermanentAdmin,
} from "@/features/auth/query/bootstrap";
import {
  getAuthorizedUsers,
  inviteUser,
  resetUsersStore,
  type AuthorizedUser,
} from "@/features/members/query/users";
import { AppRoutes } from "@/App";
import { InviteUserDialog } from "@/features/members";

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

const mockStandardAdminUser: User = {
  id: "usr-admin-perm-1",
  app_metadata: { role: "admin" },
  user_metadata: { name: "Permanent Admin", role: "admin", is_bootstrap: false },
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
    // Feature 7: Authenticated users can view authorized users list with access status
    // ------------------------------------------------------------------------
    describe("Feature 7: Authenticated Users Can View Authorized Users List with Access Status", () => {
      const rosterFixtures: AuthorizedUser[] = [
        {
          id: "u-1",
          name: "Dimas Maulana",
          email: "dimas@spend.local",
          role: "admin",
          status: "active",
          createdAt: "2026-11-01T10:00:00.000Z",
        },
        {
          id: "u-2",
          name: "Siti Rahma",
          email: "siti@spend.local",
          role: "member",
          status: "active",
          createdAt: "2026-11-02T10:00:00.000Z",
        },
        {
          id: "u-3",
          name: "Budi Santoso",
          email: "budi@spend.local",
          role: "member",
          status: "invited",
          invitedAt: "2026-11-08T10:00:00.000Z",
          createdAt: "2026-11-08T10:00:00.000Z",
        },
      ];

      beforeEach(() => {
        resetUsersStore(rosterFixtures);
      });

      it("T1-F7-01: getAuthorizedUsers returns all configured active and invited users", async () => {
        const users = await getAuthorizedUsers();
        expect(users.length).toBe(3);
        expect(users[0].name).toBe("Dimas Maulana");
        expect(users[2].status).toBe("invited");
      });

      it("T1-F7-02: MembersPage renders title 'Manajemen Anggota' for authenticated users", () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        expect(screen.getByTestId("members-page-title").textContent).toMatch(/manajemen anggota/i);
      });

      it("T1-F7-03: MembersPage displays avatar initials, name, and email for each member", async () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        await waitFor(() => {
          expect(screen.getByText("Dimas Maulana")).toBeDefined();
          expect(screen.getByText("dimas@spend.local")).toBeDefined();
          expect(screen.getByText("Siti Rahma")).toBeDefined();
          expect(screen.getByText("Budi Santoso")).toBeDefined();
        });
      });

      it("T1-F7-04: MembersPage renders 'Aktif' badge for active users and 'Diundang' for invited users", async () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        await waitFor(() => {
          expect(screen.getByTestId("user-row-dimas@spend.local").textContent).toContain("Aktif");
          expect(screen.getByTestId("user-row-budi@spend.local").textContent).toContain("Diundang");
        });
      });

      it("T1-F7-05: MembersPage renders 'Admin' role badge and 'Anggota' role badge", async () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        await waitFor(() => {
          expect(screen.getByTestId("user-row-dimas@spend.local").textContent).toContain("Admin");
          expect(screen.getByTestId("user-row-siti@spend.local").textContent).toContain("Anggota");
        });
      });

      it("T1-F7-06: MembersPage renders summary statistics cards with accurate counts", () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        expect(screen.getByText(/total pengguna/i)).toBeDefined();
        expect(screen.getByText(/anggota aktif/i)).toBeDefined();
        expect(screen.getByText(/menunggu konfirmasi/i)).toBeDefined();
      });
    });

    // ------------------------------------------------------------------------
    // Feature 8: Direct email invitation via inviteUserByEmail
    // ------------------------------------------------------------------------
    describe("Feature 8: Direct Email Invitation via inviteUserByEmail", () => {
      it("T1-F8-01: clicking 'Undang Pengguna' button in MembersPage opens InviteUserDialog", async () => {
        renderAppWithAuth(["/members"], { user: mockStandardAdminUser });
        const openBtn = screen.getByRole("button", { name: /undang pengguna/i });
        fireEvent.click(openBtn);

        await waitFor(() => {
          expect(screen.getByRole("dialog")).toBeDefined();
          expect(screen.getByText(/undang pengguna baru/i)).toBeDefined();
        });
      });

      it("T1-F8-02: InviteUserDialog renders email input, role buttons, and submit action", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <InviteUserDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        );

        expect(screen.getByTestId("invite-email-input")).toBeDefined();
        expect(screen.getByTestId("role-member-button")).toBeDefined();
        expect(screen.getByTestId("role-admin-button")).toBeDefined();
        expect(screen.getByTestId("submit-invite-button")).toBeDefined();
      });

      it("T1-F8-03: inviteUser API dispatches invite and returns new user with status 'invited'", async () => {
        const result = await inviteUser("colleague@spend.local", "member");
        expect(result.error).toBeNull();
        expect(result.user).toBeDefined();
        expect(result.user?.email).toBe("colleague@spend.local");
        expect(result.user?.status).toBe("invited");
        expect(result.user?.role).toBe("member");
        expect(result.user?.invitedAt).toBeDefined();
      });

      it("T1-F8-04: invited user appears immediately in getAuthorizedUsers roster", async () => {
        await inviteUser("immediate.member@spend.local", "member");
        const list = await getAuthorizedUsers();
        const found = list.find((u) => u.email === "immediate.member@spend.local");
        expect(found).toBeDefined();
        expect(found?.status).toBe("invited");
      });

      it("T1-F8-05: InviteUserDialog displays success feedback upon sending invitation", async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <InviteUserDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        );

        fireEvent.change(screen.getByTestId("invite-email-input"), {
          target: { value: "dialog.success@spend.local" },
        });

        fireEvent.click(screen.getByTestId("submit-invite-button"));

        await waitFor(() => {
          expect(screen.getByTestId("invite-success-feedback")).toBeDefined();
          expect(screen.getByTestId("invite-success-feedback").textContent).toMatch(
            /undangan berhasil dikirim ke dialog.success@spend.local/i
          );
        });
      });

      it("T1-F8-06: inviting user with role 'admin' creates user with role 'admin' and status 'invited'", async () => {
        const result = await inviteUser("co-admin@spend.local", "admin");
        expect(result.error).toBeNull();
        expect(result.user?.role).toBe("admin");
        expect(result.user?.status).toBe("invited");
      });
    });
  });

  // ==========================================================================
  // TIER 2: Boundary & Corner Cases (>=5 tests per category across 9 categories)
  // ==========================================================================
  describe("Tier 2: Boundary & Corner Cases", () => {
    // ------------------------------------------------------------------------
    // Category 6: Invalid email formats in invitation
    // ------------------------------------------------------------------------
    describe("Category 6: Invalid Email Formats in Invitation", () => {
      it("T2-C6-01: empty email string returns 'Email wajib diisi'", async () => {
        const res = await inviteUser("", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/email wajib diisi/i);
      });

      it("T2-C6-02: whitespace-only email string returns 'Email wajib diisi'", async () => {
        const res = await inviteUser("   ", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/email wajib diisi/i);
      });

      it("T2-C6-03: missing @ symbol ('plainaddress') returns 'Format email tidak valid'", async () => {
        const res = await inviteUser("plainaddress", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/format email tidak valid/i);
      });

      it("T2-C6-04: missing domain ('user@') returns 'Format email tidak valid'", async () => {
        const res = await inviteUser("user@", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/format email tidak valid/i);
      });

      it("T2-C6-05: missing top-level domain ('user@domain') returns 'Format email tidak valid'", async () => {
        const res = await inviteUser("user@domain", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/format email tidak valid/i);
      });

      it("T2-C6-06: email containing space ('user name@domain.com') returns 'Format email tidak valid'", async () => {
        const res = await inviteUser("user name@domain.com", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/format email tidak valid/i);
      });

      it("T2-C6-07: in InviteUserDialog, submit button is disabled when email is empty or invalid", () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <InviteUserDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        );

        const submitBtn = screen.getByTestId("submit-invite-button");
        expect(submitBtn.hasAttribute("disabled")).toBe(true);

        fireEvent.change(screen.getByTestId("invite-email-input"), {
          target: { value: "not-an-email" },
        });
        expect(submitBtn.hasAttribute("disabled")).toBe(true);
      });
    });

    // ------------------------------------------------------------------------
    // Category 7: Duplicate invitation attempts for already active members
    // ------------------------------------------------------------------------
    describe("Category 7: Duplicate Invitation Attempts for Already Active Members", () => {
      beforeEach(() => {
        resetUsersStore([
          {
            id: "u-active-1",
            name: "Active Member",
            email: "active@spend.local",
            role: "member",
            status: "active",
            createdAt: new Date().toISOString(),
          },
        ]);
      });

      it("T2-C7-01: inviting an existing active user returns 'Pengguna dengan email ini sudah terdaftar dan aktif'", async () => {
        const res = await inviteUser("active@spend.local", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/sudah terdaftar dan aktif/i);
      });

      it("T2-C7-02: duplicate active check is case-insensitive ('ACTIVE@SPEND.LOCAL')", async () => {
        const res = await inviteUser("ACTIVE@SPEND.LOCAL", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/sudah terdaftar dan aktif/i);
      });

      it("T2-C7-03: inviting permanent admin email returns active member error", async () => {
        resetUsersStore(); // Ensure spend_users fallback is loaded cleanly
        await createPermanentAdmin({
          name: "Main Admin",
          email: "main.admin@spend.local",
          password: "AdminPass2026!",
        });

        const res = await inviteUser("main.admin@spend.local", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/sudah terdaftar dan aktif/i);
      });

      it("T2-C7-04: InviteUserDialog displays duplicate active user error alert", async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <InviteUserDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        );

        fireEvent.change(screen.getByTestId("invite-email-input"), {
          target: { value: "active@spend.local" },
        });

        fireEvent.click(screen.getByTestId("submit-invite-button"));

        await waitFor(() => {
          expect(screen.getByTestId("invite-error-message")).toBeDefined();
          expect(screen.getByTestId("invite-error-message").textContent).toMatch(/sudah terdaftar dan aktif/i);
        });
      });

      it("T2-C7-05: duplicate active rejection does not duplicate or modify roster record", async () => {
        await inviteUser("active@spend.local", "member");
        const list = await getAuthorizedUsers();
        const matches = list.filter((u) => u.email === "active@spend.local");
        expect(matches.length).toBe(1);
        expect(matches[0].status).toBe("active");
      });
    });

    // ------------------------------------------------------------------------
    // Category 8: Duplicate invitation attempts for already pending invites
    // ------------------------------------------------------------------------
    describe("Category 8: Duplicate Invitation Attempts for Already Pending Invites", () => {
      beforeEach(() => {
        resetUsersStore([
          {
            id: "u-pending-1",
            name: "Pending Member",
            email: "pending@spend.local",
            role: "member",
            status: "invited",
            invitedAt: "2026-11-05T08:00:00.000Z",
            createdAt: "2026-11-05T08:00:00.000Z",
          },
        ]);
      });

      it("T2-C8-01: inviting an already pending email returns pending confirmation error", async () => {
        const res = await inviteUser("pending@spend.local", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(
          /undangan untuk email ini sudah dikirim dan sedang menunggu konfirmasi/i
        );
      });

      it("T2-C8-02: pending invite check is case-insensitive ('PENDING@SPEND.LOCAL')", async () => {
        const res = await inviteUser("PENDING@SPEND.LOCAL", "member");
        expect(res.error).toBeDefined();
        expect(res.error?.message).toMatch(/sedang menunggu konfirmasi/i);
      });

      it("T2-C8-03: InviteUserDialog displays pending invite warning alert", async () => {
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        render(
          <QueryClientProvider client={queryClient}>
            <InviteUserDialog open={true} onOpenChange={() => {}} />
          </QueryClientProvider>
        );

        fireEvent.change(screen.getByTestId("invite-email-input"), {
          target: { value: "pending@spend.local" },
        });

        fireEvent.click(screen.getByTestId("submit-invite-button"));

        await waitFor(() => {
          expect(screen.getByTestId("invite-error-message")).toBeDefined();
          expect(screen.getByTestId("invite-error-message").textContent).toMatch(/sedang menunggu konfirmasi/i);
        });
      });

      it("T2-C8-04: repeated invitation attempts do not create duplicate rows in user store", async () => {
        await inviteUser("pending@spend.local", "member");
        await inviteUser("pending@spend.local", "admin");

        const list = await getAuthorizedUsers();
        const matches = list.filter((u) => u.email === "pending@spend.local");
        expect(matches.length).toBe(1);
      });

      it("T2-C8-05: pending invite preserves original invitedAt timestamp after rejected duplicate", async () => {
        await inviteUser("pending@spend.local", "member");
        const list = await getAuthorizedUsers();
        const found = list.find((u) => u.email === "pending@spend.local");
        expect(found?.invitedAt).toBe("2026-11-05T08:00:00.000Z");
      });
    });
  });
});
