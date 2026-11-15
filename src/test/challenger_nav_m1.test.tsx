import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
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

function renderAppLayoutWithAuth(
  initialRoute: string = "/",
  authUser: User | null = mockUser,
  initialLocale: "en" | "id" = "id"
) {
  localStorage.setItem(LOCALE_STORAGE_KEY, initialLocale);

  const authValue: AuthContextType = {
    user: authUser,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <I18nProvider>
          <MemoryRouter initialEntries={[initialRoute]}>
            <AppLayout>
              <div data-testid="test-child-content">
                <h1>Target Content</h1>
              </div>
            </AppLayout>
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
  // Invariant 1: Mobile Hamburger Drawer Strictly 12 Items
  // =========================================================================
  describe("Invariant 1: Mobile Hamburger Drawer Navigation", () => {
    it("renders drawer closed initially, and opens on toggle click", () => {
      const { container } = renderAppLayoutWithAuth("/");

      // Initially closed
      let drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      expect(drawer).toBeNull();

      // Find mobile hamburger button
      const toggleBtn = container.querySelector("header button.lg\\:hidden") as HTMLButtonElement;
      expect(toggleBtn).not.toBeNull();

      // Click to open
      act(() => {
        fireEvent.click(toggleBtn);
      });

      drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      expect(drawer).not.toBeNull();
    });

    it("drawer strictly contains exactly 12 navigation links (never more, never less)", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const toggleBtn = container.querySelector("header button.lg\\:hidden") as HTMLButtonElement;
      act(() => {
        fireEvent.click(toggleBtn);
      });

      const drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      expect(drawer).not.toBeNull();

      const drawerLinks = drawer!.querySelectorAll("a");
      expect(drawerLinks.length).toBe(12);
    });

    it("drawer links match the exact expected 12 routes and exclude /calendar and /investments", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const toggleBtn = container.querySelector("header button.lg\\:hidden") as HTMLButtonElement;
      act(() => {
        fireEvent.click(toggleBtn);
      });

      const drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      const drawerLinks = drawer!.querySelectorAll("a");
      const hrefs = Array.from(drawerLinks).map((a) => a.getAttribute("href"));

      const expectedRoutes = [
        "/",
        "/budget",
        "/transactions",
        "/inbox",
        "/wallets",
        "/debts",
        "/goals",
        "/recurring",
        "/reports",
        "/advisor",
        "/members",
        "/profile",
      ];

      expect(hrefs).toEqual(expectedRoutes);

      // Strict negative assertions
      expect(hrefs).not.toContain("/calendar");
      expect(hrefs).not.toContain("/investments");
    });

    it("clicking any link in drawer automatically closes the mobile drawer", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const toggleBtn = container.querySelector("header button.lg\\:hidden") as HTMLButtonElement;
      act(() => {
        fireEvent.click(toggleBtn);
      });

      let drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      expect(drawer).not.toBeNull();

      // Click the first link (Dashboard)
      const firstLink = drawer!.querySelector("a") as HTMLAnchorElement;
      act(() => {
        fireEvent.click(firstLink);
      });

      // Drawer must now be closed
      drawer = container.querySelector("div.lg\\:hidden.border-b.bg-background");
      expect(drawer).toBeNull();
    });

    it("clicking toggle button a second time closes the mobile drawer", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const toggleBtn = container.querySelector("header button.lg\\:hidden") as HTMLButtonElement;

      // Open
      act(() => {
        fireEvent.click(toggleBtn);
      });
      expect(container.querySelector("div.lg\\:hidden.border-b.bg-background")).not.toBeNull();

      // Close
      act(() => {
        fireEvent.click(toggleBtn);
      });
      expect(container.querySelector("div.lg\\:hidden.border-b.bg-background")).toBeNull();
    });

    it("suppresses mobile hamburger button entirely when user is unauthenticated", () => {
      const { container } = renderAppLayoutWithAuth("/", null);
      const toggleBtn = container.querySelector("header button.lg\\:hidden");
      expect(toggleBtn).toBeNull();
    });
  });

  // =========================================================================
  // Invariant 2: Mobile Bottom Navigation Bar Strictly 4 Tabs
  // =========================================================================
  describe("Invariant 2: Mobile Bottom Bar Navigation", () => {
    it("strictly contains exactly 4 navigation tabs", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      expect(bottomNav).not.toBeNull();

      const tabs = bottomNav!.querySelectorAll("a");
      expect(tabs.length).toBe(4);
    });

    it("bottom tabs correspond strictly to Dashboard, Budget, Transaksi, and Inbox", () => {
      const { container } = renderAppLayoutWithAuth("/", mockUser, "id");
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      const tabs = bottomNav!.querySelectorAll("a");

      const paths = Array.from(tabs).map((t) => t.getAttribute("href"));
      expect(paths).toEqual(["/", "/budget", "/transactions", "/inbox"]);

      const labels = Array.from(tabs).map((t) => t.textContent?.trim());
      expect(labels).toContain("Dashboard");
      expect(labels).toContain("Budget");
      expect(labels).toContain("Transaksi");
      expect(labels).toContain("Inbox");

      // Strict negative assertions
      expect(paths).not.toContain("/investments");
      expect(paths).not.toContain("/calendar");
      expect(paths).not.toContain("/members");
      expect(paths).not.toContain("/profile");
      expect(paths).not.toContain("/wallets");
    });

    it("highlights the active tab with a glass pill and inactive tabs with text-muted-foreground", () => {
      const { container } = renderAppLayoutWithAuth("/budget");
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      const tabs = bottomNav!.querySelectorAll("a");

      const budgetTab = Array.from(tabs).find((t) => t.getAttribute("href") === "/budget");
      const dashboardTab = Array.from(tabs).find((t) => t.getAttribute("href") === "/");

      expect(budgetTab?.className).toContain("bg-white/45");
      expect(budgetTab?.className).toContain("text-foreground");
      expect(dashboardTab?.className).toContain("text-muted-foreground");
    });

    it("applies safe-area-inset-bottom padding classes to prevent gesture bar clipping", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      expect(bottomNav?.className).toContain("pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]");

      const main = container.querySelector("main");
      expect(main?.className).toContain("pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]");
    });

    it("suppresses bottom navigation bar completely when user is unauthenticated", () => {
      const { container } = renderAppLayoutWithAuth("/", null);
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      expect(bottomNav).toBeNull();
    });
  });

  // =========================================================================
  // Invariant 3: Desktop Navigation Bar Invariants
  // =========================================================================
  describe("Invariant 3: Desktop Header Navigation", () => {
    it("renders desktop navbar with >= 10 links (strictly 11 links)", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      expect(desktopNav).not.toBeNull();

      const links = desktopNav!.querySelectorAll("a");
      expect(links.length).toBeGreaterThanOrEqual(10);
      expect(links.length).toBe(11);
    });

    it("strictly excludes /members and /profile from desktop navigation links", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      const links = desktopNav!.querySelectorAll("a");
      const hrefs = Array.from(links).map((l) => l.getAttribute("href"));

      expect(hrefs).not.toContain("/members");
      expect(hrefs).not.toContain("/profile");
      expect(hrefs).not.toContain("/investments");
    });

    it("contains all expected 11 core routes in desktop navigation", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      const links = desktopNav!.querySelectorAll("a");
      const hrefs = Array.from(links).map((l) => l.getAttribute("href"));

      const expected = [
        "/",
        "/budget",
        "/transactions",
        "/calendar",
        "/inbox",
        "/wallets",
        "/debts",
        "/goals",
        "/recurring",
        "/reports",
        "/advisor",
      ];

      expect(hrefs).toEqual(expected);
    });

    it("highlights the active desktop nav link with a glass pill", () => {
      const { container } = renderAppLayoutWithAuth("/transactions");
      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      const links = desktopNav!.querySelectorAll("a");

      const txLink = Array.from(links).find((l) => l.getAttribute("href") === "/transactions");
      const budgetLink = Array.from(links).find((l) => l.getAttribute("href") === "/budget");

      expect(txLink?.className).toContain("bg-white/45");
      expect(txLink?.className).toContain("text-foreground");
      expect(budgetLink?.className).toContain("text-muted-foreground");
    });

    it("suppresses desktop navigation bar when user is unauthenticated", () => {
      const { container } = renderAppLayoutWithAuth("/", null);
      const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
      expect(desktopNav).toBeNull();
    });
  });

  // =========================================================================
  // Invariant 4: User Dropdown Menu Rendering & Navigation
  // =========================================================================
  describe("Invariant 4: User Dropdown Menu & Interactions", () => {
    it("renders user dropdown trigger with icon and user identifier", () => {
      renderAppLayoutWithAuth("/", mockUser);
      const trigger = screen.getByTestId("user-dropdown-trigger");
      expect(trigger).toBeDefined();

      // Trigger contains user name or prefix
      expect(trigger.textContent).toContain("tester");

      // Trigger contains User icon svg
      const userIcon = trigger.querySelector("svg");
      expect(userIcon).not.toBeNull();
    });

    it("opens dropdown menu on trigger click and renders email, profile link, members link, and language toggle", () => {
      const { container } = renderAppLayoutWithAuth("/", mockUser, "id");
      const trigger = screen.getByTestId("user-dropdown-trigger");

      act(() => {
        fireEvent.click(trigger);
      });

      // Dropdown menu content should be visible in document
      const dropdownContent = document.querySelector('[data-slot="dropdown-menu-content"]');
      expect(dropdownContent).not.toBeNull();

      // User email rendered inside label
      expect(dropdownContent?.textContent).toContain("tester@budggt.local");

      // "Profil" link rendered
      const profileLink = dropdownContent?.querySelector('a[href="/profile"]');
      expect(profileLink).not.toBeNull();
      expect(profileLink?.textContent).toContain("Profil");

      // "Anggota" link rendered
      const membersLink = dropdownContent?.querySelector('a[href="/members"]');
      expect(membersLink).not.toBeNull();
      expect(membersLink?.textContent).toContain("Anggota");

      // Dropdown language toggle button rendered
      const dropdownLangToggle = screen.getByTestId("dropdown-language-toggle");
      expect(dropdownLangToggle).toBeDefined();
    });

    it("supports keyboard/click interaction to trigger dropdown", () => {
      renderAppLayoutWithAuth("/", mockUser);
      const trigger = screen.getByTestId("user-dropdown-trigger");

      // Verify trigger has role and aria attributes
      expect(trigger.getAttribute("aria-haspopup")).toBe("menu");

      // Triggering click/pointer on button opens dropdown
      act(() => {
        fireEvent.click(trigger);
      });

      const dropdownContent = document.querySelector('[data-slot="dropdown-menu-content"]');
      expect(dropdownContent).not.toBeNull();
    });

    it("toggling language from dropdown menu updates app language dynamically", () => {
      renderAppLayoutWithAuth("/", mockUser, "id");
      const trigger = screen.getByTestId("user-dropdown-trigger");

      act(() => {
        fireEvent.click(trigger);
      });

      const dropdownLangToggle = screen.getByTestId("dropdown-language-toggle");
      expect(dropdownLangToggle).toBeDefined();

      act(() => {
        fireEvent.click(dropdownLangToggle);
      });

      // Locale in localStorage should now be "en"
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    });

    it("gracefully handles user with extreme email length (120 chars) with truncation class", () => {
      const extremeUser: User = {
        ...mockUser,
        email: "supercalifragilisticexpialidocious.extraordinary.person.name.with.unreasonably.long.subdomains@organization.corporate.internal.co.id",
      };

      const { container } = renderAppLayoutWithAuth("/", extremeUser);
      const trigger = screen.getByTestId("user-dropdown-trigger");
      expect(trigger).toBeDefined();

      act(() => {
        fireEvent.click(trigger);
      });

      const dropdownContent = document.querySelector('[data-slot="dropdown-menu-content"]');
      const emailElem = dropdownContent?.querySelector("p.truncate");
      expect(emailElem).not.toBeNull();
      expect(emailElem?.textContent).toBe(extremeUser.email);
    });

    it("renders login button instead of user dropdown when unauthenticated", () => {
      renderAppLayoutWithAuth("/", null, "id");
      expect(screen.queryByTestId("user-dropdown-trigger")).toBeNull();

      const loginLink = screen.getByRole("button", { name: /Masuk/i });
      expect(loginLink).toBeDefined();
    });

    it("suppresses login button when already on /login route", () => {
      renderAppLayoutWithAuth("/login", null, "id");
      expect(screen.queryByTestId("user-dropdown-trigger")).toBeNull();
      // Login action button in header must be suppressed
      const loginBtn = screen.queryByRole("button", { name: /Masuk/i });
      expect(loginBtn).toBeNull();
    });
  });

  // =========================================================================
  // Invariant 6: Viewport & Layout Robustness (320px Narrow Viewport)
  // =========================================================================
  describe("Invariant 6: Viewport & Layout Robustness", () => {
    it("header navbar contains language toggle button, user dropdown, and mobile menu button at 320px", () => {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        configurable: true,
        value: 320,
      });

      const { container } = renderAppLayoutWithAuth("/");

      // Header exists and has sticky top-0
      const header = container.querySelector("header");
      expect(header).not.toBeNull();
      expect(header?.className).toContain("sticky");

      // Brand logo
      expect(screen.getByText("Spend")).toBeDefined();

      // Standalone navbar language button removed (language lives in user dropdown)
      expect(screen.queryByTestId("language-toggle-btn")).toBeNull();

      // User dropdown
      const userTrigger = screen.getByTestId("user-dropdown-trigger");
      expect(userTrigger).toBeDefined();

      // Mobile hamburger button
      const hamburger = container.querySelector("header button.lg\\:hidden");
      expect(hamburger).not.toBeNull();
    });

    it("header user dropdown label hides user text on ultra-narrow viewport via hidden sm:inline", () => {
      const { container } = renderAppLayoutWithAuth("/");
      const trigger = screen.getByTestId("user-dropdown-trigger");
      const span = trigger.querySelector("span");
      expect(span).not.toBeNull();
      expect(span?.className).toContain("hidden");
      expect(span?.className).toContain("sm:inline");
    });

    it("dropdown language item switches locale between EN and ID seamlessly", () => {
      renderAppLayoutWithAuth("/", mockUser, "id");
      act(() => {
        fireEvent.click(screen.getByTestId("user-dropdown-trigger"));
      });
      const langBtn = screen.getByTestId("dropdown-language-toggle");

      act(() => {
        fireEvent.click(langBtn);
      });

      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    });
  });
});
