import { describe, it, expect, afterEach, beforeEach, spyOn } from "bun:test";
import * as transactionsQueries from "@/features/transactions/query/queries";
import * as walletsQueries from "@/features/wallets/query/queries";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, useI18n } from "@/i18n";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { ProfilePage, SettingsPage } from "@/features/profile";
import * as profileQueries from "@/features/profile/query/queries";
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

const saved = { calls: 0 };
beforeEach(() => {
  saved.calls = 0;
  const ok = (data: any) => ({ data, isLoading: false, isFetching: false, refetch: () => {} }) as any;
  spyOn(profileQueries, "useProfile").mockReturnValue(ok(null));
  spyOn(transactionsQueries, "useTransactions").mockReturnValue(ok([]));
  spyOn(walletsQueries, "useWallets").mockReturnValue(ok([]));
  spyOn(membersQueries, "useAuthorizedUsers").mockReturnValue(ok([]));
  spyOn(profileQueries, "useUpdateProfile").mockReturnValue({
    mutateAsync: async () => {
      saved.calls++;
    },
  } as any);
});
afterEach(cleanup);

describe("Enter-to-submit: Settings PIN dialog", () => {
  it("wraps PIN field in a form with submit/cancel buttons; submit closes dialog", async () => {
    renderPage(<SettingsPage />);
    fireEvent.click(screen.getByText("Pasang PIN"));
    const input = (await screen.findByPlaceholderText("••••")) as HTMLInputElement;
    const form = input.closest("form")!;
    expect(form).toBeTruthy();
    expect(form.querySelector('button[type="submit"]')).toBeTruthy();
    expect(screen.getByText("Batal").getAttribute("type")).toBe("button");

    // Incomplete PIN: submit button disabled
    fireEvent.change(input, { target: { value: "12" } });
    expect((form.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(input, { target: { value: "1234" } });
    await act(async () => {
      fireEvent.submit(form);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(saved.calls).toBe(1);
    expect(screen.queryByPlaceholderText("••••")).toBeNull();
  });
});

describe("i18n switch is instant", () => {
  it("Profile and Settings re-render text on locale change", () => {
    renderPage(
      <>
        <ProfilePage />
        <SettingsPage />
      </>,
      "id"
    );
    expect(screen.getByText("Profil")).toBeTruthy();
    expect(screen.getByText("Pengaturan")).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(screen.getByText("Profile")).toBeTruthy();
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.queryByText("Pengaturan")).toBeNull();
  });
});
