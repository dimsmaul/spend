import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
import { TransactionsPage } from "@/features/transactions";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n";

afterEach(() => cleanup());

const user = { id: "u1", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "", email: "a@b.c" } as User;
const auth: AuthContextType = {
  user,
  session: null,
  isLoading: false,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  signOut: async () => {},
};

describe("bottom tab bar: receipt scan", () => {
  it("the camera button opens the scan dialog on Transactions, also when already there", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthContext.Provider value={auth}>
          <I18nProvider initialLocale="id">
            <MemoryRouter initialEntries={["/transactions"]}>
              <AppLayout>
                <Routes>
                  <Route path="/transactions" element={<TransactionsPage />} />
                </Routes>
              </AppLayout>
            </MemoryRouter>
          </I18nProvider>
        </AuthContext.Provider>
      </QueryClientProvider>
    );
    expect(document.querySelector('[data-slot="dialog-content"]') === null).toBe(true);
    fireEvent.click(screen.getByTestId("bottom-scan"));
    await waitFor(() => expect(document.querySelector('[data-slot="dialog-content"]') !== null).toBe(true));
  });
});
