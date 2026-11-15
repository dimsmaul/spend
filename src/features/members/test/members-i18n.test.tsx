import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, useI18n } from "@/i18n";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { MembersPage } from "@/features/members";
import * as membersQueries from "@/features/members/query/queries";

function LocaleSwitch() {
  const { setLocale } = useI18n();
  return (
    <>
      <button data-testid="to-en" onClick={() => setLocale("en")} />
      <button data-testid="to-id" onClick={() => setLocale("id")} />
    </>
  );
}

const auth: AuthContextType = {
  user: { id: "u1", email: "a@spend.local", user_metadata: { name: "A" } } as any,
  session: null,
  isLoading: false,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  signOut: async () => {},
};

function renderPage(ui: React.ReactNode, locale: "en" | "id" = "id") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={auth}>
        <I18nProvider initialLocale={locale}>
          <MemoryRouter>
            <LocaleSwitch />
            {ui}
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  spyOn(membersQueries, "useAuthorizedUsers").mockReturnValue(ok([]));
});
afterEach(cleanup);

describe("i18n switch is instant", () => {
  it("Members re-renders text on locale change", () => {
    renderPage(<MembersPage />, "id");
    expect(screen.getByText("Manajemen Anggota")).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(screen.getByText("Member Management")).toBeTruthy();
  });
});
