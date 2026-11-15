import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AuthPage } from "@/features/auth";
import { I18nProvider, useI18n } from "@/i18n";
import { getMonthNames, getWeekdayHeaders, formatLongDate, formatCompactAmount, CalendarHeader, DayBreakdownDialog } from "@/features/calendar";

afterEach(cleanup);

function auth(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    resetPasswordForEmail: async () => ({ error: null }),
    updatePassword: async () => ({ error: null }),
    ...overrides,
  } as AuthContextType;
}

const LocaleSwitch = () => {
  const { setLocale } = useI18n();
  return (
    <>
      <button data-testid="to-en" onClick={() => setLocale("en")} />
      <button data-testid="to-id" onClick={() => setLocale("id")} />
    </>
  );
};

describe("AuthPage Enter-submit + i18n", () => {
  it("submitting the login form (Enter) calls signIn", async () => {
    const calls: string[][] = [];
    render(
      <AuthContext.Provider
        value={auth({
          signIn: (async (e: string, p: string) => {
            calls.push([e, p]);
            return { error: null };
          }) as any,
        })}
      >
        <MemoryRouter initialEntries={["/login"]}>
          <AuthPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );
    const email = screen.getByPlaceholderText("nama@email.com") as HTMLInputElement;
    const form = email.closest("form")!;
    const submitBtn = form.querySelector('button[type="submit"]');
    expect(submitBtn).not.toBeNull();
    fireEvent.change(email, { target: { value: "a@b.com" } });
    fireEvent.change(form.querySelector('input[type="password"]')!, { target: { value: "secret1" } });
    fireEvent.submit(form);
    await waitFor(() => expect(calls).toEqual([["a@b.com", "secret1"]]));
  });

  it("switching locale changes rendered text instantly", () => {
    render(
      <I18nProvider initialLocale="id">
        <LocaleSwitch />
        <AuthContext.Provider value={auth()}>
          <MemoryRouter initialEntries={["/login"]}>
            <AuthPage />
          </MemoryRouter>
        </AuthContext.Provider>
      </I18nProvider>
    );
    expect(screen.getByText("Masuk ke Akun")).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(screen.getByText("Sign In to Account")).toBeTruthy();
    expect(screen.queryByText("Masuk ke Akun")).toBeNull();
    fireEvent.click(screen.getByTestId("to-id"));
    expect(screen.getByText("Masuk ke Akun")).toBeTruthy();
  });
});

describe("calendar i18n", () => {
  const tId = (k: string, p?: any) => k;
  it("helpers resolve month/weekday/date/compact via t()", () => {
    const dict: Record<string, string> = {
      "calendar.month11": "November",
      "calendar.day0": "Sunday",
      "calendar.unitThousand": "K",
    };
    const t = (k: string) => dict[k] ?? k;
    expect(getMonthNames(t)).toHaveLength(12);
    expect(getWeekdayHeaders(t)).toHaveLength(7);
    expect(formatLongDate("2026-11-15", t)).toBe("Sunday, 15 November 2026");
    expect(formatCompactAmount(65000, t)).toBe("65K");
    void tId;
  });

  it("CalendarHeader + DayBreakdownDialog follow locale", () => {
    render(
      <I18nProvider initialLocale="id">
        <LocaleSwitch />
        <CalendarHeader year={2026} month={11} onPrevMonth={() => {}} onNextMonth={() => {}} onTodayReset={() => {}} showWeekdayRow />
        <DayBreakdownDialog open onOpenChange={() => {}} dateString="2026-11-15" />
      </I18nProvider>
    );
    expect(screen.getAllByText(/November 2026/).length).toBeGreaterThan(0);
    expect(screen.getByText("Min")).toBeTruthy();
    expect(screen.getByText(/Minggu, 15 November 2026/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("to-en"));
    expect(screen.getByText("Sun")).toBeTruthy();
    expect(screen.getByText(/Sunday, 15 November 2026/)).toBeTruthy();
    expect(screen.getByText("No transactions on this date")).toBeTruthy();
  });
});
