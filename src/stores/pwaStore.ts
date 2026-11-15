import { create } from "zustand";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export const DISMISS_STORAGE_KEY = "pwa_install_dismissed";

export function checkIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const isMatchStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
  const isNavigatorStandalone = (navigator as unknown as { standalone?: boolean })?.standalone ?? false;
  return Boolean(isMatchStandalone || isNavigatorStandalone);
}

export function checkIsDismissed(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  return window.localStorage.getItem(DISMISS_STORAGE_KEY) === "true";
}

interface PwaState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  isDismissed: boolean;
  promptToInstall: () => Promise<boolean>;
  dismissPrompt: () => void;
}

export const usePwaStore = create<PwaState>((set, get) => ({
  deferredPrompt: null,
  isStandalone: checkIsStandalone(),
  isDismissed: checkIsDismissed(),

  promptToInstall: async () => {
    const { deferredPrompt } = get();
    if (!deferredPrompt) {
      return false;
    }

    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      set({ deferredPrompt: null });
      return choiceResult.outcome === "accepted";
    } catch (err) {
      console.error("Error triggering PWA install prompt:", err);
      set({ deferredPrompt: null });
      return false;
    }
  },

  dismissPrompt: () => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(DISMISS_STORAGE_KEY, "true");
      }
    } catch {
      // Ignore localStorage access errors
    }
    set({ isDismissed: true });
  },
}));

let subscribers = 0;
let detach: (() => void) | null = null;

function attachListeners(): () => void {
  const set = usePwaStore.setState;
  set({ isStandalone: checkIsStandalone(), isDismissed: checkIsDismissed() });

  const handleBeforeInstallPrompt = (e: Event) => {
    // Prevent browser default mini-infobar
    e.preventDefault();
    set({ deferredPrompt: e as BeforeInstallPromptEvent });
  };

  const handleAppInstalled = () => {
    set({ deferredPrompt: null, isStandalone: true });
  };

  window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  window.addEventListener("appinstalled", handleAppInstalled);

  // Watch for display mode changes (e.g. user installs or launches in standalone)
  const mediaQuery = window.matchMedia?.("(display-mode: standalone)");
  const handleMediaChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      set({ isStandalone: true, deferredPrompt: null });
    }
  };
  mediaQuery?.addEventListener?.("change", handleMediaChange);

  return () => {
    window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.removeEventListener("appinstalled", handleAppInstalled);
    mediaQuery?.removeEventListener?.("change", handleMediaChange);
  };
}

/**
 * Reference-counted browser listener registration: the first consumer attaches the
 * listeners, the last one detaches them and clears the captured install prompt.
 */
export function acquirePwaListeners(): () => void {
  if (subscribers++ === 0) detach = attachListeners();
  return () => {
    if (--subscribers === 0) {
      detach?.();
      detach = null;
      usePwaStore.setState({ deferredPrompt: null });
    }
  };
}
