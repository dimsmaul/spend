import { describe, it, expect, beforeEach } from "bun:test";
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";

// Helper for Mock Auth
function createMockAuthContext(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: {
      id: "challenger-m2-user",
      app_metadata: {},
      user_metadata: { name: "Empirical Challenger" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "challenger@spend.local",
    },
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });

  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem("spend_locale", "id");
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={createMockAuthContext()}>
        <I18nProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Milestone 2 Empirical Challenger Suite: Calendar Popover (R1) & Recurring Controls (R8)", () => {
  beforeEach(() => {
    cleanup();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem("spend_locale", "id");
    }
  });

  describe("Suite 4: Cross-Milestone Regression Invariants & Advisor Quarantine", () => {
    it("preserves strictly 4 items in the mobile bottom navigation bar in AppLayout", async () => {
      const { AppLayout } = await import("@/components/layout/AppLayout");
      renderWithProviders(
        <AppLayout>
          <div>Main Content</div>
        </AppLayout>
      );

      const bottomBar = document.querySelector("nav.fixed.bottom-0");
      expect(bottomBar).not.toBeNull();
      if (bottomBar) {
        const links = bottomBar.querySelectorAll("a");
        expect(links.length).toBe(4);
        const linkHrefs = Array.from(links).map((l) => l.getAttribute("href"));
        expect(linkHrefs).toEqual(["/", "/budget", "/transactions", "/inbox"]);
      }
    });
  });
});
