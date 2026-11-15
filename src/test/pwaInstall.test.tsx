import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";
import { usePwaInstall } from "@/hooks/usePwaInstall";

function createMockBeforeInstallPromptEvent() {
  const EventClass = (window as any).Event || Event;
  const event = new EventClass("beforeinstallprompt", { bubbles: true, cancelable: true });
  (event as any).platforms = ["web"];
  (event as any).promptCalled = false;
  (event as any).prompt = async function () {
    (event as any).promptCalled = true;
  };
  (event as any).userChoice = new Promise((resolve) => {
    (event as any).resolveChoice = resolve;
  });
  return event as any;
}

// Test hook harness component
function HookHarness() {
  const { isInstallable, isStandalone, isDismissed, promptToInstall, dismissPrompt } =
    usePwaInstall();
  return (
    <div>
      <span data-testid="is-installable">{String(isInstallable)}</span>
      <span data-testid="is-standalone">{String(isStandalone)}</span>
      <span data-testid="is-dismissed">{String(isDismissed)}</span>
      <button data-testid="btn-prompt" onClick={() => promptToInstall()}>
        Prompt
      </button>
      <button data-testid="btn-dismiss" onClick={() => dismissPrompt()}>
        Dismiss
      </button>
    </div>
  );
}

describe("PWA Install Prompt Lifecycle & Banner", () => {
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    originalMatchMedia = window.matchMedia;

    // Default mock: standard browser window (not standalone)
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

  it("does not render install banner initially when no beforeinstallprompt has fired", () => {
    render(<PwaInstallBanner />);
    expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
  });

  it("intercepts beforeinstallprompt, calls preventDefault(), and renders custom banner", () => {
    render(<PwaInstallBanner />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    // Verify preventDefault() was called to suppress default browser infobar
    expect(promptEvent.defaultPrevented).toBe(true);

    // Verify custom banner is now displayed
    const banner = screen.getByTestId("pwa-install-banner");
    expect(banner).toBeDefined();
    expect(banner.textContent).toContain("Install Aplikasi Spend");
    expect(screen.getByRole("button", { name: /install/i })).toBeDefined();
  });

  it("triggers prompt() on deferred event when install button is clicked", async () => {
    const onInstallMock = mock(() => {});
    render(<PwaInstallBanner onInstall={onInstallMock} />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    const installBtn = screen.getByRole("button", { name: /install/i });
    expect(installBtn).toBeDefined();

    // Click install button
    await act(async () => {
      fireEvent.click(installBtn);
    });

    // Verify prompt() was called on the captured event
    expect(promptEvent.promptCalled).toBe(true);

    // Resolve user choice as accepted
    await act(async () => {
      promptEvent.resolveChoice({ outcome: "accepted", platform: "web" });
    });

    // Callback should have fired
    expect(onInstallMock).toHaveBeenCalled();
  });

  it("records preference in localStorage and hides banner on dismiss action", () => {
    const onDismissMock = mock(() => {});
    render(<PwaInstallBanner onDismiss={onDismissMock} />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    expect(screen.getByTestId("pwa-install-banner")).toBeDefined();

    // Click dismiss button ("Nanti")
    const dismissBtn = screen.getByRole("button", { name: /nanti/i });
    act(() => {
      fireEvent.click(dismissBtn);
    });

    // Banner should disappear
    expect(screen.queryByTestId("pwa-install-banner")).toBeNull();

    // localStorage should record dismissed state
    expect(localStorage.getItem("pwa_install_dismissed")).toBe("true");
    expect(onDismissMock).toHaveBeenCalled();
  });

  it("persists dismissal and suppresses banner on subsequent mounts", () => {
    localStorage.setItem("pwa_install_dismissed", "true");

    render(<PwaInstallBanner />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    // Even after beforeinstallprompt fires, banner remains suppressed due to localStorage flag
    expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
  });

  it("suppresses install banner when running in display-mode: standalone", () => {
    // Mock standalone display mode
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

    render(<PwaInstallBanner />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    // Banner must stay hidden when already in standalone mode
    expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
  });

  it("hides banner when appinstalled event fires", () => {
    render(<PwaInstallBanner />);

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    expect(screen.getByTestId("pwa-install-banner")).toBeDefined();

    // Simulate browser firing appinstalled event
    act(() => {
      const EventClass = (window as any).Event || Event;
      window.dispatchEvent(new EventClass("appinstalled"));
    });

    // Banner should hide immediately
    expect(screen.queryByTestId("pwa-install-banner")).toBeNull();
  });

  it("hook correctly manages installable, standalone, and dismissed states", async () => {
    render(<HookHarness />);

    expect(screen.getByTestId("is-installable").textContent).toBe("false");
    expect(screen.getByTestId("is-standalone").textContent).toBe("false");
    expect(screen.getByTestId("is-dismissed").textContent).toBe("false");

    const promptEvent = createMockBeforeInstallPromptEvent();
    act(() => {
      window.dispatchEvent(promptEvent);
    });

    expect(screen.getByTestId("is-installable").textContent).toBe("true");

    // Click dismiss via harness
    act(() => {
      fireEvent.click(screen.getByTestId("btn-dismiss"));
    });

    expect(screen.getByTestId("is-dismissed").textContent).toBe("true");
    expect(localStorage.getItem("pwa_install_dismissed")).toBe("true");
  });
});
