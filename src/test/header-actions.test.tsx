import { afterEach, expect, test } from "bun:test";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
import { HeaderActions } from "@/components/layout/header-actions";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";

afterEach(() => cleanup());

test("a page's buttons sit in the top bar, beside the title", () => {
  const auth: AuthContextType = {
    user: { id: "u1", email: "tester@budggt.local", user_metadata: {} } as unknown as User,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };
  render(
    <AuthContext.Provider value={auth}>
      <I18nProvider>
        <MemoryRouter initialEntries={["/advisor"]}>
          <AppLayout>
            <HeaderActions>
              <button type="button">aksi halaman</button>
            </HeaderActions>
          </AppLayout>
        </MemoryRouter>
      </I18nProvider>
    </AuthContext.Provider>,
  );

  const header = screen.getByTestId("page-title").closest("header")!;
  expect(header.contains(screen.getByText("aksi halaman"))).toBe(true);
  expect(screen.getByTestId("page-scroll").contains(screen.getByText("aksi halaman"))).toBe(false);
});
