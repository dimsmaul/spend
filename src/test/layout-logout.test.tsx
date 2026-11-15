import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";

const user = { id: "u1", email: "tester@budggt.local", user_metadata: { name: "Tester" } } as unknown as User;

function renderLayout(signOut: () => Promise<void>, locale: "id" | "en" = "id") {
  localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  const authValue: AuthContextType = {
    user,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut,
  };
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={authValue}>
        <I18nProvider>
          <MemoryRouter>
            <AppLayout>
              <div />
            </AppLayout>
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe("user dropdown: logout", () => {
  it("shows a Logout item in the user dropdown and calls signOut when clicked", () => {
    let signedOut = 0;
    renderLayout(async () => {
      signedOut++;
    });

    act(() => {
      fireEvent.click(screen.getByTestId("user-dropdown-trigger"));
    });
    const item = screen.getByTestId("dropdown-logout");
    expect(item.textContent).toContain("Keluar");

    act(() => {
      fireEvent.click(item);
    });
    expect(signedOut).toBe(1);
  });

  it("uses the English label when the language is English", () => {
    renderLayout(async () => {}, "en");
    act(() => {
      fireEvent.click(screen.getByTestId("user-dropdown-trigger"));
    });
    expect(screen.getByTestId("dropdown-logout").textContent).toContain("Log Out");
  });
});
