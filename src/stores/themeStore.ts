import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "spend_theme";

const isMode = (v: unknown): v is ThemeMode => v === "light" || v === "dark" || v === "system";

function read(key: string): string | null {
  try {
    return typeof window !== "undefined" ? (window.localStorage?.getItem(key) ?? null) : null;
  } catch {
    return null; // storage blocked
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage?.setItem(key, value);
  } catch {
    // Ignore storage write errors
  }
}

function getStoredMode(): ThemeMode {
  const v = read(THEME_STORAGE_KEY);
  return isMode(v) ? v : "system";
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
  // browser / status bar colour follows the chosen theme (the media-query tags in index.html only follow the OS)
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute("media");
    m.setAttribute("content", dark ? "#09090b" : "#ffffff");
  });
}

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

/** Persisted theme choice: light, dark or system. */
export const useThemeStore = create<ThemeState>((set) => ({
  mode: getStoredMode(),
  setMode: (mode) => {
    set({ mode });
    applyTheme(mode);
    write(THEME_STORAGE_KEY, mode);
  },
}));

// Apply right when the app loads, and keep following the OS while the mode is "system".
applyTheme(useThemeStore.getState().mode);
systemQuery()?.addEventListener?.("change", () => {
  if (useThemeStore.getState().mode === "system") applyTheme("system");
});
