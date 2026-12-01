import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { I18nProvider } from "@/i18n";
import { useThemeStore, THEME_STORAGE_KEY } from "@/stores/themeStore";
import { ThemeDialog } from "../components/theme-dialog";

afterEach(() => {
  cleanup();
  useThemeStore.getState().setMode("system");
});

describe("ThemeDialog", () => {
  it("switches the colour mode at once and remembers it", async () => {
    render(
      <I18nProvider initialLocale="id">
        <ThemeDialog open onOpenChange={() => {}} />
      </I18nProvider>
    );

    const [light, dark] = (await screen.findAllByRole("button")).filter((b) => b.hasAttribute("aria-pressed"));
    fireEvent.click(dark);
    expect(useThemeStore.getState().mode).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    fireEvent.click(light);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(light.getAttribute("aria-pressed")).toBe("true");
  });
});
