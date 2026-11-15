import { describe, it, expect, beforeEach } from "bun:test";
import { useThemeStore, THEME_STORAGE_KEY } from "@/stores/themeStore";

const isDark = () => document.documentElement.classList.contains("dark");

describe("themeStore", () => {
  beforeEach(() => {
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove("dark");
  });

  it("dark adds the `dark` class on <html>, light removes it, and the choice is persisted", () => {
    useThemeStore.getState().setMode("dark");
    expect(isDark()).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    useThemeStore.getState().setMode("light");
    expect(isDark()).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("system follows the OS preference", () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as any;
    useThemeStore.getState().setMode("system");
    expect(isDark()).toBe(true);
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any;
    useThemeStore.getState().setMode("system");
    expect(isDark()).toBe(false);
    window.matchMedia = original;
  });
});
