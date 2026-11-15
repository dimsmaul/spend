import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "spend_theme";

const isMode = (v: unknown): v is ThemeMode => v === "light" || v === "dark" || v === "system";

function getStoredMode(): ThemeMode {
  try {
    const v = typeof window !== "undefined" ? window.localStorage?.getItem(THEME_STORAGE_KEY) : null;
    if (isMode(v)) return v;
  } catch {
    // Ignore storage read errors
  }
  return "system";
}

const systemQuery = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

/** shadcn dark mode = the `dark` class on <html> (the variables live in index.css). */
export function applyTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const dark = mode === "dark" || (mode === "system" && !!systemQuery()?.matches);
  document.documentElement.classList.toggle("dark", dark);
}

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/** Persisted theme choice: light, dark, or follow the system (default). */
export const useThemeStore = create<ThemeState>((set) => ({
  mode: getStoredMode(),
  setMode: (mode) => {
    set({ mode });
    applyTheme(mode);
    try {
      window.localStorage?.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage write errors
    }
  },
}));

// Apply right when the app loads, and keep following the OS while the mode is "system".
applyTheme(useThemeStore.getState().mode);
systemQuery()?.addEventListener?.("change", () => {
  if (useThemeStore.getState().mode === "system") applyTheme("system");
});
