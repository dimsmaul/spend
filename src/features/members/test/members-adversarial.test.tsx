import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import {
  getAuthorizedUsers,
  inviteUser,
  acceptInvitation,
  removeUser,
  revokeInvitation,
  resetUsersStore,
  type AuthorizedUser,
} from "../query/users";
import { supabase } from "@/lib/supabase";
import { AppRoutes } from "@/App";
import { MembersPage, InviteUserDialog } from "@/features/members";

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
    resetUsersStore(initialFixture);
  });

  afterEach(() => {
    cleanup();
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 1: Malformed & Adversarial Email Payloads
  // --------------------------------------------------------------------------
  describe("Challenge 1: Malformed & Adversarial Email Payloads", () => {
    const sqlInjectionPayloads = [
      "' OR '1'='1",
      "admin@spend.local'; DROP TABLE profiles; --",
      "admin'--@spend.local",
      "\" OR \"\"=\"\"@domain.com",
      "' UNION SELECT * FROM auth.users --",
      "test'; WAITFOR DELAY '0:0:5'--@example.com",
      "admin'/*comment*/@spend.local",
    ];

    for (const payload of sqlInjectionPayloads) {
      it(`rejects SQL injection email payload: ${payload.slice(0, 35)}...`, async () => {
        const result = await inviteUser(payload, "member");
        expect(result.error).not.toBeNull();
        expect(result.user).toBeUndefined();
        expect(result.error?.message).toMatch(/Format email tidak valid|Email wajib diisi/);

        // Verify roster was not corrupted
        const roster = await getAuthorizedUsers();
        expect(roster.length).toBe(2);
        expect(roster.some((u) => u.email.includes("DROP") || u.email.includes("UNION"))).toBe(false);
      });
    }

    const xssPayloads = [
      "<script>alert('xss')</script>",
      "<img src=x onerror=alert(1)>",
      "<svg/onload=alert(document.cookie)>@domain.com",
      "\"><script>alert(1)</script>@spend.local",
      "javascript:alert(1)@example.com",
      "<iframe src=\"javascript:alert(1)\">@example.com",
      "<b onmouseover=alert(1)>test@domain.com",
    ];

    for (const payload of xssPayloads) {
      it(`rejects XSS email payload: ${payload.slice(0, 35)}...`, async () => {
        const result = await inviteUser(payload, "member");
        expect(result.error).not.toBeNull();
        expect(result.user).toBeUndefined();
        expect(result.error?.message).toBe("Format email tidak valid");

        // Verify no script tags leaked into roster
        const roster = await getAuthorizedUsers();
        expect(roster.some((u) => u.email.includes("<script>") || u.email.includes("<img"))).toBe(false);
      });
    }

    it("rejects pure whitespace and control character strings", async () => {
      const whitespacePayloads = [
        "",
        "   ",
        "\t\t\t",
        "\n\r\n",
        "  \t \n ",
      ];

      for (const ws of whitespacePayloads) {
        const result = await inviteUser(ws, "member");
        expect(result.error).not.toBeNull();
        expect(result.error?.message).toBe("Email wajib diisi");
      }
    });

    it("rejects internal whitespace within email address", async () => {
      const internalWhitespace = [
        "user name@spend.local",
        "user@ spend.local",
        "user@spend .local",
        "user @spend.local",
        "user\t@spend.local",
        "user\n@spend.local",
      ];

      for (const ws of internalWhitespace) {
        const result = await inviteUser(ws, "member");
        expect(result.error).not.toBeNull();
        expect(result.error?.message).toBe("Format email tidak valid");
      }
    });

    it("rejects Unicode null bytes and illegal control characters", async () => {
      const nullBytePayloads = [
        "test\0@spend.local",
        "test@spend\0.local",
        "test\u0000@spend.local",
        "test\x00@spend.local",
        "test\x1f@spend.local",
      ];

      for (const nb of nullBytePayloads) {
        const result = await inviteUser(nb, "member");
        // Null bytes or control chars must not cause unhandled crashes
        expect(result.user).toBeUndefined();
      }
    });

    it("handles very long strings (300+ chars and 10,000 chars) without ReDoS or hang", async () => {
      const longLocalPart = "a".repeat(300) + "@spend.local";
      const start1 = performance.now();
      const res1 = await inviteUser(longLocalPart, "member");
      const elapsed1 = performance.now() - start1;
      expect(elapsed1).toBeLessThan(2500); // Resolves promptly without hanging
      expect(res1.user || res1.error).toBeDefined();

      const longDomain = "user@" + "d".repeat(300) + ".local";
      const start2 = performance.now();
      const res2 = await inviteUser(longDomain, "member");
      const elapsed2 = performance.now() - start2;
      expect(elapsed2).toBeLessThan(2500);
      expect(res2.user || res2.error).toBeDefined();

      // Stress ReDoS probe with 10,000 characters
      const massiveNonEmail = "x".repeat(10000);
      const start3 = performance.now();
      const res3 = await inviteUser(massiveNonEmail, "member");
      const elapsed3 = performance.now() - start3;
      expect(elapsed3).toBeLessThan(500); // Linear regex scan completes quickly
      expect(res3.error?.message).toBe("Format email tidak valid");
    }, 10000);

    it("handles leading and trailing whitespace safely by trimming valid email", async () => {
      const paddedEmail = "   valid.invitee@spend.local   \t";
      const result = await inviteUser(paddedEmail, "member");
      expect(result.error).toBeNull();
      expect(result.user?.email).toBe("valid.invitee@spend.local");
    });
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 2: Duplicate Invitations & Race Conditions
  // --------------------------------------------------------------------------
  describe("Challenge 2: Duplicate Invitations & Race Conditions", () => {
    it("strictly rejects inviting an already active member across case permutations", async () => {
      const casePermutations = [
        "admin@spend.local",
        "ADMIN@SPEND.LOCAL",
        "Admin@Spend.Local",
        "  admin@spend.local  ",
        "ADMIN@SPEND.LOCAL   ",
      ];

      for (const email of casePermutations) {
        const result = await inviteUser(email, "member");
        expect(result.error).not.toBeNull();
        expect(result.error?.message).toBe(
          "Pengguna dengan email ini sudah terdaftar dan aktif"
        );
        expect(result.user).toBeUndefined();
      }
    });

    it("strictly rejects inviting an already pending invite across case permutations", async () => {
      const casePermutations = [
        "pending@spend.local",
        "PENDING@SPEND.LOCAL",
        "Pending@Spend.Local",
        "  pending@spend.local  ",
      ];

      for (const email of casePermutations) {
        const result = await inviteUser(email, "admin");
        expect(result.error).not.toBeNull();
        expect(result.error?.message).toBe(
          "Undangan untuk email ini sudah dikirim dan sedang menunggu konfirmasi"
        );
        expect(result.user).toBeUndefined();
      }
    });

    it("handles concurrent invitation bursts without creating duplicate roster entries", async () => {
      const concurrentEmail = "burst.candidate@spend.local";
      const burstAttempts = Array.from({ length: 8 }, () =>
        inviteUser(concurrentEmail, "member")
      );

      const results = await Promise.all(burstAttempts);
      const successCount = results.filter((r) => r.error === null && r.user).length;
      expect(successCount).toBeGreaterThanOrEqual(1);

      // Verify that getAuthorizedUsers contains exactly ONE entry for this email
      const roster = await getAuthorizedUsers();
      const matches = roster.filter(
        (u) => u.email.toLowerCase() === concurrentEmail
      );
      expect(matches.length).toBe(1);
    });
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 3: Complete De-provisioning & Re-invitation Lifecycle
  // --------------------------------------------------------------------------
  describe("Challenge 3: Complete De-provisioning & Re-invitation Lifecycle", () => {
    it("executes multi-step de-provisioning, revocation, re-invitation, activation, and removal", async () => {
      const testEmail = "lifecycle.member@spend.local";

      // 1. Invite as member
      const step1 = await inviteUser(testEmail, "member");
      expect(step1.error).toBeNull();
      expect(step1.user?.status).toBe("invited");
      expect(step1.user?.role).toBe("member");

      // Verify present in roster
      let roster = await getAuthorizedUsers();
      expect(roster.some((u) => u.email === testEmail)).toBe(true);

      // 2. Revoke invitation via email
      const step2 = await revokeInvitation(testEmail);
      expect(step2.error).toBeNull();
      roster = await getAuthorizedUsers();
      expect(roster.some((u) => u.email === testEmail)).toBe(false);

      // 3. Re-invite with escalated role "admin"
      const step3 = await inviteUser(testEmail, "admin");
      expect(step3.error).toBeNull();
      expect(step3.user?.status).toBe("invited");
      expect(step3.user?.role).toBe("admin");

      // 4. Revoke invitation via user ID
      const invitedUserId = step3.user!.id;
      const step4 = await revokeInvitation(invitedUserId);
      expect(step4.error).toBeNull();
      roster = await getAuthorizedUsers();
      expect(roster.some((u) => u.email === testEmail)).toBe(false);

      // 5. Re-invite again as member
      const step5 = await inviteUser(testEmail, "member");
      expect(step5.error).toBeNull();

      // 6. Accept invitation
      const step6 = await acceptInvitation(testEmail);
      expect(step6.error).toBeNull();
      expect(step6.user?.status).toBe("active");
      expect(step6.user?.role).toBe("member");

      // Verify active in roster
      roster = await getAuthorizedUsers();
      const activeUser = roster.find((u) => u.email === testEmail);
      expect(activeUser?.status).toBe("active");

      // 7. Remove active user from roster
      const step7 = await removeUser(activeUser!.id);
      expect(step7.error).toBeNull();
      roster = await getAuthorizedUsers();
      expect(roster.some((u) => u.email === testEmail)).toBe(false);

      // 8. Safely handle non-existent user removal
      const step8 = await removeUser("non-existent-user-id");
      expect(step8.error).toBeNull();

      // 9. Input validation for removeUser and acceptInvitation
      const step9 = await removeUser("");
      expect(step9.error?.message).toBe("ID atau email tidak valid");

      const step10 = await acceptInvitation("");
      expect(step10.error?.message).toBe("Token atau email tidak boleh kosong");

      const step11 = await acceptInvitation("random-invalid-token");
      expect(step11.error?.message).toBe("Undangan tidak ditemukan atau token tidak valid");

      // 12. Uninvited email address acceptance challenge:
      // An email that was NEVER invited MUST be rejected rather than automatically creating an active user!
      const step12 = await acceptInvitation("uninvited.intruder@spend.local");
      expect(step12.error).not.toBeNull();
      expect(step12.error?.message).toBe("Undangan tidak ditemukan atau token tidak valid");
      expect(step12.user).toBeUndefined();
      roster = await getAuthorizedUsers();
      expect(roster.some((u) => u.email === "uninvited.intruder@spend.local")).toBe(false);
    }, 25000);
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 5: Supabase Auth inviteUserByEmail Integration
  // --------------------------------------------------------------------------
  describe("Challenge 5: Supabase Auth inviteUserByEmail Dispatch & Fallback", () => {
    it("dispatches inviteUserByEmail when supabase.auth.admin is available", async () => {
      let dispatchedEmail: string | null = null;
      let dispatchedOptions: any = null;

      // Mock admin client on supabase.auth
      (supabase.auth as any).admin = {
        inviteUserByEmail: async (email: string, options: any) => {
          dispatchedEmail = email;
          dispatchedOptions = options;
          return {
            data: { user: { id: "sb-mock-user-uuid-999", email } as any },
            error: null,
          } as any;
        },
      };

      const result = await inviteUser("supabase.invitee@spend.local", "admin");
      expect(result.error).toBeNull();
      expect(dispatchedEmail as any).toBe("supabase.invitee@spend.local");
      expect(dispatchedOptions).toBeDefined();
      expect(dispatchedOptions.redirectTo).toContain("/auth/callback");
      expect(dispatchedOptions.data?.role).toBe("admin");
      expect(dispatchedOptions.data?.name).toBe("supabase.invitee");
      expect(result.user?.id).toBe("sb-mock-user-uuid-999");
    });

    it("gracefully falls back to local store when inviteUserByEmail throws an error", async () => {
      (supabase.auth as any).admin = {
        inviteUserByEmail: async () => {
          throw new Error("Supabase Auth service 503 Unavailable");
        },
      };

      const result = await inviteUser("resilient.offline@spend.local", "member");
      // Resilient fallback creates local invited user
      expect(result.error).toBeNull();
      expect(result.user).toBeDefined();
      expect(result.user?.email).toBe("resilient.offline@spend.local");
      expect(result.user?.status).toBe("invited");
      expect(result.user?.id).toMatch(/^usr-inv-/);
    });

    it("gracefully handles when supabase.auth.admin is undefined", async () => {
      (supabase.auth as any).admin = undefined;

      const result = await inviteUser("noadmin.client@spend.local", "member");
      expect(result.error).toBeNull();
      expect(result.user?.email).toBe("noadmin.client@spend.local");
      expect(result.user?.status).toBe("invited");
    });
  });

  // --------------------------------------------------------------------------
  // CHALLENGE 6: UI Resilience & Sanitization
  // --------------------------------------------------------------------------
  describe("Challenge 6: UI Resilience & Escaping in MembersPage and InviteDialog", () => {
    it("InviteUserDialog disables submit button on malicious or malformed inputs", () => {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <InviteUserDialog open={true} onOpenChange={() => {}} />
        </QueryClientProvider>
      );

      const emailInput = screen.getByTestId("invite-email-input");
      const submitBtn = screen.getByTestId("submit-invite-button") as HTMLButtonElement;

      // Initial empty state: disabled
      expect(submitBtn.disabled).toBe(true);

      // Malformed inputs
      const badInputs = [
        "notanemail",
        "<script>alert(1)</script>",
        "user@",
        "user@localhost",
        "user @domain.com",
      ];

      for (const bad of badInputs) {
        fireEvent.change(emailInput, { target: { value: bad } });
        expect(submitBtn.disabled).toBe(true);
      }

      // Valid email enables button
      fireEvent.change(emailInput, { target: { value: "valid.user@spend.local" } });
      expect(submitBtn.disabled).toBe(false);
    });

    it("MembersPage renders safely with adversarial characters in user roster without executing scripts", async () => {
      const adversarialUsers: AuthorizedUser[] = [
        {
          id: "adv-1",
          name: "<script>alert('xss-name')</script>",
          email: "xss.clean@spend.local",
          role: "member",
          status: "active",
          createdAt: "2026-11-09T00:00:00.000Z",
        },
      ];
      resetUsersStore(adversarialUsers);

      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <MembersPage />
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId("member-name")).toBeDefined();
        // React text node escapes string content
        expect(screen.getByTestId("member-name").textContent).toBe(
          "<script>alert('xss-name')</script>"
        );
      });
    });

    it("MembersPage search handles special regex and SQL metacharacters safely", async () => {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={queryClient}>
          <MembersPage />
        </QueryClientProvider>
      );

      const searchInput = screen.getByTestId("members-search-input");

      const dangerousQueries = [
        ".*+?^${}()|[]\\",
        "'' OR 1=1 --",
        "<script>",
        "%_[]^",
      ];

      for (const q of dangerousQueries) {
        // Must not throw RegExp syntax error or unhandled crash
        fireEvent.change(searchInput, { target: { value: q } });
        expect(screen.getByTestId("members-search-input")).toBeDefined();
      }
    });
  });
});
