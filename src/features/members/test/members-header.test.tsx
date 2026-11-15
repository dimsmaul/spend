import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { MembersPage } from "@/features/members";
import * as membersQueries from "@/features/members/query/queries";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";

const mockUser: User = {
  id: "usr-challenger-m1-001",
  app_metadata: { role: "admin" },
  user_metadata: { name: "Adversarial Tester" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "tester@budggt.local",
};

function renderMembersPage(initialLocale: "en" | "id" = "id") {
  localStorage.setItem(LOCALE_STORAGE_KEY, initialLocale);

  const authValue: AuthContextType = {
    user: mockUser,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  spyOn(membersQueries, "useAuthorizedUsers").mockReturnValue({
    data: [
      {
        id: "usr-1",
        name: "Member Satu",
        email: "member1@spend.local",
        role: "member",
        status: "active",
        createdAt: "2026-01-01T00:00:00Z",
      },
    ],
    isLoading: false,
    refetch: () => {},
    isFetching: false,
  } as any);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <I18nProvider>
          <MemoryRouter initialEntries={["/members"]}>
            <MembersPage />
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Empirical Challenger Suite: Navigation & Shell Invariants (M1 / R10 / R9)", () => {
  beforeEach(() => {
    cleanup();
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  });

  afterEach(() => {
    cleanup();
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  });

  // =========================================================================
  // Invariant 5: MembersPage Header Title & Icon Absence
  // =========================================================================
  describe("Invariant 5: MembersPage Header Title & Users Icon Removal", () => {
    it("renders h1 with data-testid='members-page-title' and exact text 'Manajemen Anggota'", () => {
      renderMembersPage("id");

      const title = screen.getByTestId("members-page-title");
      expect(title).toBeDefined();
      expect(title.tagName.toLowerCase()).toBe("h1");
      expect(title.textContent?.trim()).toBe("Manajemen Anggota");
    });

    it("strictly verifies h1[data-testid='members-page-title'] has ZERO icon/svg children", () => {
      renderMembersPage("id");

      const title = screen.getByTestId("members-page-title");
      const svgs = title.querySelectorAll("svg");
      expect(svgs.length).toBe(0);

      // Verify no Users or other Lucide icon class
      const iconClasses = title.querySelector("[class*='lucide'], [data-slot*='icon']");
      expect(iconClasses).toBeNull();
    });

    it("verifies other functional icons in MembersPage remain intact outside the header h1", () => {
      const { container } = renderMembersPage("id");

      // Verify stats cards still have their respective icons
      const statsTotalCard = screen.getByTestId("stat-total-members").closest('[data-slot="card"]');
      expect(statsTotalCard?.querySelector("svg")).not.toBeNull();

      // Verify "Undang Pengguna" button retains UserPlus icon
      const inviteBtn = screen.getByTestId("open-invite-dialog-button");
      expect(inviteBtn.querySelector("svg")).not.toBeNull();
    });
  });
});
