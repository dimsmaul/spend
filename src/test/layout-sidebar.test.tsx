import { afterEach, describe, expect, it } from "bun:test";
import React from "react";
import { readFileSync } from "node:fs";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";

const user = { id: "u1", email: "tester@budggt.local", user_metadata: { name: "Tester" } } as unknown as User;
const desktopWidth = window.innerWidth;

function renderLayout(path: string, as: User | null = user, width = 1280) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  const auth: AuthContextType = {
    user: as,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };
  return render(
    <AuthContext.Provider value={auth}>
      <I18nProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppLayout>
            <div>Page Content</div>
          </AppLayout>
        </MemoryRouter>
      </I18nProvider>
    </AuthContext.Provider>
  );
}

const menuHrefs = () =>
  Array.from(document.querySelectorAll('[data-slot="sidebar-menu-button"]'))
    .map((el) => el.getAttribute("href"))
    .filter(Boolean);

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: desktopWidth });
});

describe("app sidebar", () => {
  it("keeps the content card at screen height and scrolls only inside it", () => {
    renderLayout("/");
    const card = document.querySelector('[data-slot="sidebar-inset"]')!;
    expect(card.parentElement!.className).toContain("h-svh");
    expect(card.className).toContain("overflow-hidden");
    expect(screen.getByTestId("page-scroll").className).toContain("overflow-y-auto");
  });

  it("lists the brand, quick add and every page, without investments", () => {
    renderLayout("/");
    expect(menuHrefs()).toEqual([
      "/",
      "/transactions?action=add",
      "/",
      "/transactions",
      "/budget",
      "/calendar",
      "/inbox",
      "/wallets",
      "/debts",
      "/goals",
      "/recurring",
      "/reports",
      "/advisor",
    ]);
  });

  it("marks the current page, also on its detail routes, and titles the header", () => {
    renderLayout("/budget/123");
    const current = document.querySelectorAll('[aria-current="page"]');
    expect(current.length).toBe(1);
    expect(current[0].getAttribute("href")).toBe("/budget");
    expect(screen.getByTestId("page-title").textContent).toBe("Budget");
  });

  it("opens as a sheet on phones and closes after picking a page", () => {
    renderLayout("/", user, 360);
    expect(menuHrefs()).toEqual([]);

    act(() => {
      fireEvent.click(document.querySelector('[data-slot="sidebar-trigger"]')!);
    });
    expect(menuHrefs()).toContain("/wallets");

    act(() => {
      fireEvent.click(document.querySelector('a[href="/wallets"]')!);
    });
    expect(screen.getByTestId("page-title").textContent).toBe("Dompet");
    expect(document.querySelector('[data-mobile="true"][data-open]')).toBeNull();
  });

  it("shows no sidebar when signed out", () => {
    renderLayout("/login", null);
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
    expect(screen.getByText("Spend")).toBeDefined();
  });

  it("keeps viewport-fit=cover for phone cutouts", () => {
    expect(readFileSync("index.html", "utf8")).toContain("viewport-fit=cover");
  });
});
