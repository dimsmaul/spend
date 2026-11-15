import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";

const mockAuthenticatedUser: User = {
  id: "test-user-uuid-001",
  app_metadata: {},
  user_metadata: { name: "Test User" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "dimas@budggt.local",
};

function renderLayoutWithWidth(width: number, initialRoute: string = "/") {
  // Set window innerWidth
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  });

  const authValue: AuthContextType = {
    user: mockAuthenticatedUser,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };

  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <AppLayout>
          <div data-testid="page-content" className="w-full">
            <h1 className="text-xl font-bold truncate">Dashboard Page Content</h1>
            <p className="truncate">Sample description for financial tracking</p>
          </div>
        </AppLayout>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("Responsive Layout & Viewport Verification", () => {
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  describe("Desktop Layout (1024px, 1280px, 1440px)", () => {
    const desktopWidths = [1024, 1280, 1440];

    desktopWidths.forEach((width) => {
      it(`renders desktop header navigation bar at ${width}px width`, () => {
        const { container } = renderLayoutWithWidth(width);

        // Header desktop navigation must be present with lg:flex class
        const desktopNav = container.querySelector("header nav.hidden.lg\\:flex");
        expect(desktopNav).not.toBeNull();

        // Verify key navigation links exist inside desktop header
        const links = desktopNav?.querySelectorAll("a");
        expect(links).toBeDefined();
        expect(links!.length).toBeGreaterThanOrEqual(10);

        const linkLabels = Array.from(links!).map((l) => l.textContent?.trim());
        expect(linkLabels).toContain("Dashboard");
        expect(linkLabels).toContain("Budget");
        expect(linkLabels).toContain("Transaksi");
        expect(linkLabels).not.toContain("Investasi");
        expect(linkLabels).toContain("Dompet");
        expect(linkLabels).toContain("Laporan");
      });

      it(`marks bottom navigation bar with lg:hidden at ${width}px`, () => {
        const { container } = renderLayoutWithWidth(width);

        // Mobile bottom navigation bar must have lg:hidden so desktop hides it
        const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
        expect(bottomNav).not.toBeNull();
        expect(bottomNav?.className).toContain("lg:hidden");
      });

      it(`applies desktop padding lg:pb-6 to main container at ${width}px`, () => {
        const { container } = renderLayoutWithWidth(width);
        const main = container.querySelector("main");
        expect(main).not.toBeNull();
        expect(main?.className).toContain("lg:pb-6");
      });
    });
  });

  describe("Mobile Layout (360px, 390px, 412px)", () => {
    const mobileWidths = [360, 390, 412];

    mobileWidths.forEach((width) => {
      it(`renders mobile bottom navigation bar with safe-area padding at ${width}px width`, () => {
        const { container } = renderLayoutWithWidth(width);

        // Bottom nav is rendered
        const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
        expect(bottomNav).not.toBeNull();

        // Bottom nav contains safe-area-inset-bottom padding
        expect(bottomNav?.className).toMatch(/safe-area-inset-bottom/);

        // Contains essential quick-action tabs for mobile users
        const mobileTabs = bottomNav?.querySelectorAll("a");
        expect(mobileTabs).toBeDefined();
        expect(mobileTabs!.length).toBe(4);

        const tabLabels = Array.from(mobileTabs!).map((t) => t.textContent?.trim());
        expect(tabLabels).toContain("Dashboard");
        expect(tabLabels).toContain("Budget");
        expect(tabLabels).toContain("Transaksi");
        expect(tabLabels).toContain("Inbox");
        expect(tabLabels).not.toContain("Investasi");
      });

      it(`provides safe bottom padding on main container at ${width}px to prevent bottom bar overlap`, () => {
        const { container } = renderLayoutWithWidth(width);
        const main = container.querySelector("main");
        expect(main).not.toBeNull();

        // Must include safe area and bottom bar clearance (pb-[calc(5rem+env(...))])
        expect(main?.className).toMatch(/safe-area-inset-bottom/);
      });

      it(`provides mobile menu toggle button with lg:hidden at ${width}px`, () => {
        const { container } = renderLayoutWithWidth(width);
        const toggleButton = container.querySelector("header button.lg\\:hidden");
        expect(toggleButton).not.toBeNull();
      });
    });
  });

  describe("Android Mobile Viewport Overflow Prevention", () => {
    it("ensures main container and children use flex-col and container constraints without overflow", () => {
      const { container } = renderLayoutWithWidth(360);

      const rootDiv = container.firstElementChild as HTMLElement;
      expect(rootDiv).not.toBeNull();
      expect(rootDiv.className).toContain("flex-col");
      expect(rootDiv.className).toContain("min-h-screen");

      const main = container.querySelector("main");
      expect(main).not.toBeNull();
      expect(main?.className).toContain("container");
      expect(main?.className).toContain("mx-auto");
      expect(main?.className).toContain("px-4");

      const pageContent = screen.getByTestId("page-content");
      expect(pageContent).toBeDefined();
    });

    it("verifies index.html has viewport-fit=cover preventing Android cutout clipping", () => {
      const fs = require("node:fs");
      const path = require("node:path");
      const htmlPath = path.resolve(import.meta.dirname, "../../index.html");
      const html = fs.readFileSync(htmlPath, "utf-8");

      expect(html).toContain("viewport-fit=cover");
      expect(html).toContain("width=device-width");
    });
  });
});
