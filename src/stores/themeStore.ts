import { create } from "zustand";
import {
  DEFAULT_BACKGROUND,
  backgroundCss,
  isBackgroundSetting,
  type BackgroundSetting,
} from "@/features/theme/query/theme-presets";

export type ThemeMode = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "spend_theme";
export const BACKGROUND_STORAGE_KEY = "spend_background";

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

function getStoredBackground(): BackgroundSetting {
  try {
    const parsed = JSON.parse(read(BACKGROUND_STORAGE_KEY) ?? "null");
    if (isBackgroundSetting(parsed)) return parsed;
  } catch {
    // corrupt value: fall back to the default
  }
  return DEFAULT_BACKGROUND;
}

const systemQuery = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

/** The picture/gradient behind the glass, as the CSS variable `--app-bg` that index.css paints on <body>. */
function applyBackground(bg: BackgroundSetting, dark: boolean) {
  if (typeof document === "undefined") return;
  document.documentElement.style.setProperty("--app-bg", backgroundCss(bg, dark));
}

/** shadcn dark mode = the `dark` class on <html> (the variables live in index.css). */
export function applyTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const dark = mode === "dark" || (mode === "system" && !!systemQuery()?.matches);
  document.documentElement.classList.toggle("dark", dark);
  // browser / status bar colour follows the chosen theme (the media-query tags in index.html only follow the OS)
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute("media");
    m.setAttribute("content", dark ? "#09090b" : "#f1f1f1");
  });
  applyBackground(useThemeStore.getState().background, dark);
}

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  background: BackgroundSetting;
  /** `persist: false` is for a value that just came from the database (no write back). */
  setBackground: (background: BackgroundSetting, options?: { persist?: boolean }) => void;
}

/** Persisted theme choice (light, dark or system) and background (preset or uploaded image). */
export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: getStoredMode(),
  setMode: (mode) => {
    set({ mode });
    applyTheme(mode);
    write(THEME_STORAGE_KEY, mode);
  },
  background: getStoredBackground(),
  setBackground: (background, options) => {
    set({ background });
    applyTheme(get().mode);
    if (options?.persist !== false) write(BACKGROUND_STORAGE_KEY, JSON.stringify(background));
  },
}));

// Apply right when the app loads, and keep following the OS while the mode is "system".
applyTheme(useThemeStore.getState().mode);
systemQuery()?.addEventListener?.("change", () => {
  if (useThemeStore.getState().mode === "system") applyTheme("system");
});
