import { describe, it, expect, beforeEach, afterEach, mock, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fs from "node:fs";
import path from "node:path";
import type { User } from "@supabase/supabase-js";

import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { AppLayout } from "@/components/layout/AppLayout";
import { AuthContext, type AuthContextType } from "@/test/authContext";

// Helper to create mock BeforeInstallPromptEvent
function createMockBeforeInstallPromptEvent(id = "1") {
  const EventClass = (window as any).Event || Event;
  const event = new EventClass("beforeinstallprompt", { bubbles: true, cancelable: true });
  (event as any).id = id;
  (event as any).platforms = ["web", "play"];
  (event as any).promptCalled = false;
  (event as any).prompt = async function () {
    (event as any).promptCalled = true;
  };
  (event as any).userChoice = new Promise((resolve) => {
    (event as any).resolveChoice = resolve;
  });
  return event as any;
}

const mockAuthenticatedUser: User = {
  id: "test-user-adversarial-001",
  app_metadata: {},
  user_metadata: { name: "Adversarial Tester" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "challenger@budggt.local",
};

function renderLayoutWithWidth(width: number, children: React.ReactNode) {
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
      <MemoryRouter initialEntries={["/"]}>
        <AppLayout>{children}</AppLayout>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("PWA Adversarial Empirical Suite", () => {
  const rootSpend = path.resolve(import.meta.dirname, "../..");
  const distDir = path.resolve(rootSpend, "dist");
  const publicDir = path.resolve(rootSpend, "public");
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as any;
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.matchMedia = originalMatchMedia;
  });

  // =========================================================================
  // SECTION 1: Manifest & Workbox Precache Adversarial Stress
  // =========================================================================
  describe("1. Manifest & Precache Stress", () => {
    const manifestDistPath = path.resolve(distDir, "manifest.webmanifest");
    const swDistPath = path.resolve(distDir, "sw.js");

    it("verifies built manifest is strictly valid JSON with required W3C fields and valid start_url", () => {
      expect(fs.existsSync(manifestDistPath)).toBe(true);

      const rawContent = fs.readFileSync(manifestDistPath, "utf-8");
      // Must not throw syntax error on parse
      const manifest = JSON.parse(rawContent);

      // W3C Mandatory & Standard Properties Check
      expect(typeof manifest.name).toBe("string");
      expect(manifest.name.length).toBeGreaterThan(0);
      expect(manifest.name).toBe("Spend");

      expect(typeof manifest.short_name).toBe("string");
      expect(manifest.short_name.length).toBeGreaterThan(0);
      expect(manifest.short_name).toBe("Spend");

      expect(typeof manifest.description).toBe("string");
      expect(manifest.description.length).toBeGreaterThan(0);

      // Display mode must be standalone per PWA standard
      expect(manifest.display).toBe("standalone");

      // start_url must be defined and valid
      expect(typeof manifest.start_url).toBe("string");
      expect(manifest.start_url).toBe("/");

      // scope must be defined and start_url must be within scope
      expect(typeof manifest.scope).toBe("string");
      expect(manifest.scope).toBe("/");
      expect(manifest.start_url.startsWith(manifest.scope)).toBe(true);

      // Theme and Background colors
      expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(manifest.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(manifest.theme_color).toBe("#f1f1f1");
      expect(manifest.background_color).toBe("#f1f1f1");

      // App ID and Categories
      expect(manifest.id).toBe("/");
      expect(Array.isArray(manifest.categories)).toBe(true);
      expect(manifest.categories).toContain("finance");
      expect(manifest.categories).toContain("productivity");

      // Icons array validation
      expect(Array.isArray(manifest.icons)).toBe(true);
      expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

      manifest.icons.forEach((icon: any) => {
        expect(typeof icon.src).toBe("string");
        expect(icon.src.length).toBeGreaterThan(0);
        expect(typeof icon.sizes).toBe("string");
        expect(icon.sizes).toMatch(/^\d+x\d+$/);
        expect(icon.type).toBe("image/png");
        expect(icon.purpose).toContain("maskable");
      });
    });

    it("verifies all icon files referenced in manifest exist on disk in public/ and dist/ with valid PNG magic bytes", () => {
      const manifest = JSON.parse(fs.readFileSync(manifestDistPath, "utf-8"));
      // PNG header magic bytes: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
      const pngMagic = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

      for (const icon of manifest.icons) {
        const cleanName = icon.src.replace(/^\//, "");
        const publicIconPath = path.resolve(publicDir, cleanName);
        const distIconPath = path.resolve(distDir, cleanName);

        // Check existence in public/
        expect(fs.existsSync(publicIconPath)).toBe(true);
        const publicBuffer = fs.readFileSync(publicIconPath);
        expect(publicBuffer.length).toBeGreaterThan(1000);
        expect(publicBuffer.subarray(0, 8).equals(pngMagic)).toBe(true);

        // Check existence in dist/
        expect(fs.existsSync(distIconPath)).toBe(true);
        const distBuffer = fs.readFileSync(distIconPath);
        expect(distBuffer.length).toBeGreaterThan(1000);
        expect(distBuffer.subarray(0, 8).equals(pngMagic)).toBe(true);

        // Verify exact pixel dimensions in PNG IHDR chunk (offset 16 for width, offset 20 for height)
        const [expectedW, expectedH] = icon.sizes.split("x").map(Number);
        const actualWidth = distBuffer.readUInt32BE(16);
        const actualHeight = distBuffer.readUInt32BE(20);
        expect(actualWidth).toBe(expectedW);
        expect(actualHeight).toBe(expectedH);
      }
    });

    it("verifies Workbox precache in dist/sw.js contains every emitted .woff2 font and .svg icon", () => {
      expect(fs.existsSync(swDistPath)).toBe(true);
      const swCode = fs.readFileSync(swDistPath, "utf-8");

      // Find all emitted .woff2 font files in dist/assets
      const distAssetsDir = path.resolve(distDir, "assets");
      expect(fs.existsSync(distAssetsDir)).toBe(true);
      const assetFiles = fs.readdirSync(distAssetsDir);
      const woff2Files = assetFiles.filter((f) => f.endsWith(".woff2"));

      expect(woff2Files.length).toBeGreaterThanOrEqual(5);

      // Every single emitted .woff2 font file must appear in sw.js
      for (const woff2 of woff2Files) {
        expect(swCode).toContain(woff2);
      }

      // Find all emitted .svg files in dist
      const distFiles = fs.readdirSync(distDir);
      const svgFiles = distFiles.filter((f) => f.endsWith(".svg"));
      expect(svgFiles.length).toBeGreaterThanOrEqual(2); // favicon.svg, icons.svg

      for (const svg of svgFiles) {
        expect(swCode).toContain(svg);
      }

      // Precache must include registerSW.js, index.html, manifest.webmanifest
      expect(swCode).toContain("registerSW.js");
      expect(swCode).toContain("index.html");
      expect(swCode).toContain("manifest.webmanifest");

      // Verify NavigationRoute fallback is properly configured
      expect(swCode).toContain("NavigationRoute");
      expect(swCode).toContain("createHandlerBoundToURL");
    });
  });

  // =========================================================================
  // SECTION 2: Install Prompt Adversarial Testing
  // =========================================================================
  describe("2. Install Prompt Adversarial Testing", () => {
    it("handles rapid double-firing of beforeinstallprompt without duplicating banner or corrupting event handling", async () => {
      const onInstallMock = mock(() => {});
      render(<PwaInstallBanner onInstall={onInstallMock} />);

      const event1 = createMockBeforeInstallPromptEvent("prompt-1");
      const event2 = createMockBeforeInstallPromptEvent("prompt-2");

      // Rapid successive dispatch of beforeinstallprompt
      act(() => {
        window.dispatchEvent(event1);
        window.dispatchEvent(event2);
      });

      // Both events should have default prevented
      expect(event1.defaultPrevented).toBe(true);
      expect(event2.defaultPrevented).toBe(true);

      // Only ONE banner element must exist in DOM
      const banners = screen.getAllByTestId("pwa-install-banner");
      expect(banners.length).toBe(1);

      // Clicking install triggers the active deferred prompt
      const installButton = screen.getByRole("button", { name: /install/i });
      await act(async () => {
        fireEvent.click(installButton);
      });

      // Event 2 (the latest one) should have had prompt() called
      expect(event2.promptCalled).toBe(true);

      // Resolve choice as accepted
      await act(async () => {
        event2.resolveChoice({ outcome: "accepted", platform: "web" });
      });

      expect(onInstallMock).toHaveBeenCalledTimes(1);
    });

    it("persists dismissal across multiple page mounts and survives localStorage exceptions gracefully", () => {
      // Mount 1: Render and dismiss
      const { unmount: unmount1 } = render(<PwaInstallBanner />);
      const event1 = createMockBeforeInstallPromptEvent("prompt-1");
      act(() => {
        window.dispatchEvent(event1);
      });

      expect(screen.getByTestId("pwa-install-banner")).toBeDefined();

      const dismissBtn = screen.getByRole("button", { name: /nanti/i });
      act(() => {
        fireEvent.click(dismissBtn);
      });

      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      expect(localStorage.getItem("pwa_install_dismissed")).toBe("true");
      unmount1();

      // Mount 2: Remount with persisted localStorage dismissal
      const { unmount: unmount2 } = render(<PwaInstallBanner />);
      const event2 = createMockBeforeInstallPromptEvent("prompt-2");
      act(() => {
        window.dispatchEvent(event2);
      });
      // Banner must remain suppressed
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      unmount2();

      // Mount 3: Another mount
      const { unmount: unmount3 } = render(<PwaInstallBanner />);
      const event3 = createMockBeforeInstallPromptEvent("prompt-3");
      act(() => {
        window.dispatchEvent(event3);
      });
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      unmount3();

      // Adversarial test: localStorage throws (private browsing quota / security error)
      localStorage.clear();
      const setItemSpy = spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("QuotaExceededError", "QuotaExceededError");
      });

      render(<PwaInstallBanner />);
      const event4 = createMockBeforeInstallPromptEvent("prompt-4");
      act(() => {
        window.dispatchEvent(event4);
      });

      expect(screen.getByTestId("pwa-install-banner")).toBeDefined();
      const dismissBtn4 = screen.getByRole("button", { name: /nanti/i });

      // Dismissing should NOT crash the app even if localStorage throws
      act(() => {
        fireEvent.click(dismissBtn4);
      });
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();

      setItemSpy.mockRestore();
    });

    it("completely suppresses install banner in standalone display-mode and iOS standalone mode", () => {
      // 1. Android/Desktop standalone matchMedia
      window.matchMedia = ((query: string) => ({
        matches: query.includes("display-mode: standalone"),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as any;

      const { unmount: unmountStandalone } = render(<PwaInstallBanner />);
      const promptEvent = createMockBeforeInstallPromptEvent();
      act(() => {
        window.dispatchEvent(promptEvent);
      });
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      unmountStandalone();

      // 2. iOS navigator.standalone = true
      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as any;

      Object.defineProperty(navigator, "standalone", {
        writable: true,
        configurable: true,
        value: true,
      });

      const { unmount: unmountIos } = render(<PwaInstallBanner />);
      act(() => {
        window.dispatchEvent(promptEvent);
      });
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
      unmountIos();

      // Cleanup navigator.standalone
      delete (navigator as any).standalone;
    });

    it("dynamically hides open banner when display-mode changes to standalone during active session", () => {
      let mediaListeners: Array<(e: any) => void> = [];

      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: (_event: string, cb: any) => {
          mediaListeners.push(cb);
        },
        removeEventListener: (_event: string, cb: any) => {
          mediaListeners = mediaListeners.filter((l) => l !== cb);
        },
        dispatchEvent: () => false,
      })) as any;

      render(<PwaInstallBanner />);
      const promptEvent = createMockBeforeInstallPromptEvent();
      act(() => {
        window.dispatchEvent(promptEvent);
      });

      expect(screen.getByTestId("pwa-install-banner")).toBeDefined();

      // Trigger dynamic media query change to standalone
      act(() => {
        mediaListeners.forEach((listener) => {
          listener({ matches: true, media: "(display-mode: standalone)" });
        });
      });

      // Banner must now be gone
      expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
    });
  });

  // =========================================================================
  // SECTION 3: Mobile Viewport Layout Stress
  // =========================================================================
  describe("3. Mobile Viewport Layout Stress", () => {
    it("verifies safe-area inset padding is declared for mobile bottom bar and content clearance", () => {
      const { container } = renderLayoutWithWidth(360, <div>Test Content</div>);

      // Bottom bar must use env(safe-area-inset-bottom)
      const bottomNav = container.querySelector("nav.lg\\:hidden.fixed.bottom-0");
      expect(bottomNav).not.toBeNull();
      expect(bottomNav?.className).toContain("pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]");

      // Main content must have bottom clearance to prevent bottom bar from overlapping content
      const main = container.querySelector("main");
      expect(main).not.toBeNull();
      expect(main?.className).toContain("pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]");
    });

    it("verifies PWA install banner handles narrow 320px viewport with long title and text truncation", () => {
      render(
        <div style={{ width: "320px" }}>
          <PwaInstallBanner />
        </div>
      );

      const promptEvent = createMockBeforeInstallPromptEvent();
      act(() => {
        window.dispatchEvent(promptEvent);
      });

      const banner = screen.getByTestId("pwa-install-banner");
      expect(banner).toBeDefined();

      // Check banner structural layout for responsive wrapping
      const flexContainer = banner.querySelector(".flex-col.sm\\:flex-row");
      expect(flexContainer).not.toBeNull();

      // Title and paragraph should have truncate
      const title = banner.querySelector("h4");
      expect(title?.className).toContain("truncate");

      const desc = banner.querySelector("p");
      expect(desc?.className).toContain("truncate");
    });

    it("verifies mobile navigation hamburger menu toggle works cleanly at 320px without layout overflow", () => {
      const { container } = renderLayoutWithWidth(320, <div>Child Content</div>);

      // Hamburger button must be present with lg:hidden
      const menuBtn = container.querySelector("header button.lg\\:hidden");
      expect(menuBtn).not.toBeNull();

      // Initial state: menu dropdown closed
      expect(container.querySelector(".grid.grid-cols-2")).toBeNull();

      // Click menu toggle
      act(() => {
        fireEvent.click(menuBtn!);
      });

      // Menu dropdown should now be open
      const menuDropdown = container.querySelector('[data-testid="mobile-menu"]');
      expect(menuDropdown).not.toBeNull();

      // All nav links (including Anggota) must be rendered in grid
      const navLinks = menuDropdown?.querySelectorAll("a");
      expect(navLinks?.length).toBe(12);


      // Close menu by clicking toggle again
      act(() => {
        fireEvent.click(menuBtn!);
      });
      expect(container.querySelector(".grid.grid-cols-2")).toBeNull();
    });
  });

  // Additional adversarial hook resilience
  describe("4. Hook Edge Cases & Error Resilience", () => {
    function HookTestComponent({ onResult }: { onResult: (res: any) => void }) {
      const pwa = usePwaInstall();
      return (
        <div>
          <button data-testid="run-prompt" onClick={async () => {
            const res = await pwa.promptToInstall();
            onResult(res);
          }}>Prompt</button>
        </div>
      );
    }

    it("gracefully catches and recovers when deferredPrompt.prompt() throws internal error", async () => {
      let promptResult: boolean | null = null;
      render(<HookTestComponent onResult={(res) => { promptResult = res; }} />);

      const event = createMockBeforeInstallPromptEvent("failing-event");
      // Simulate browser throwing an internal error during prompt()
      event.prompt = async () => {
        throw new Error("Browser prompt dismissed abnormally");
      };

      act(() => {
        window.dispatchEvent(event);
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("run-prompt"));
      });

      // Must catch error and return false without crashing
      expect(promptResult as any).toBe(false);
    });

    it("returns false safely when promptToInstall is invoked with no active prompt event", async () => {
      let promptResult: boolean | null = null;
      render(<HookTestComponent onResult={(res) => { promptResult = res; }} />);

      await act(async () => {
        fireEvent.click(screen.getByTestId("run-prompt"));
      });

      expect(promptResult as any).toBe(false);
    });
  });
});
