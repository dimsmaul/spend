import React from "react";
import { describe, it, expect, beforeEach, afterAll } from "bun:test";
import { render, screen, act } from "@testing-library/react";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import { useI18n } from "@/i18n/useI18n";

// Test Consumer Component
function TestConsumer() {
  const { locale, setLocale, t, formatCurrency, formatDate } = useI18n();

  return (
    <div>
      <span data-testid="current-locale">{locale}</span>
      <span data-testid="nav-budget">{t("nav.budget")}</span>
      <span data-testid="members-title">{t("members.title")}</span>
      <span data-testid="common-save">{t("common.save")}</span>
      <span data-testid="currency-positive">{formatCurrency(65000)}</span>
      <span data-testid="currency-negative">{formatCurrency(-15000)}</span>
      <span data-testid="currency-zero">{formatCurrency(0)}</span>
      <span data-testid="currency-nan">{formatCurrency(NaN)}</span>
      <span data-testid="date-formatted">
        {formatDate("2026-11-14T00:00:00Z", { day: "numeric", month: "short", year: "numeric" })}
      </span>
      <span data-testid="interpolation">
        {t("Interpolate {name} with {{count}}", { name: "Alice", count: 42 })}
      </span>
      <span data-testid="fallback-key">{t("missing.test.key")}</span>
      <button data-testid="set-id-btn" onClick={() => setLocale("id")}>
        ID
      </button>
      <button data-testid="set-en-btn" onClick={() => setLocale("en")}>
        EN
      </button>
    </div>
  );
}

describe("I18n Framework Suite (Milestone 1 / R9)", () => {
  beforeEach(() => {
    // Clear storage for fresh test state
    localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  afterAll(() => {
    // Restore Indonesian fallback for other test suites
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  });

  it("T1: Defaults to 'en' when localStorage is unset/cleared", () => {
    render(
      <I18nProvider>
        <TestConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("current-locale").textContent).toBe("en");
    expect(screen.getByTestId("nav-budget").textContent).toBe("Budget");
    expect(screen.getByTestId("members-title").textContent).toBe("Member Management");
    expect(screen.getByTestId("common-save").textContent).toBe("Save");
  });

  it("T2: Switches to 'id' dynamically and updates translations and formatting", () => {
    render(
      <I18nProvider>
        <TestConsumer />
      </I18nProvider>
    );

    act(() => {
      screen.getByTestId("set-id-btn").click();
    });

    expect(screen.getByTestId("current-locale").textContent).toBe("id");
    expect(screen.getByTestId("members-title").textContent).toBe("Manajemen Anggota");
    expect(screen.getByTestId("common-save").textContent).toBe("Simpan");
    expect(screen.getByTestId("currency-positive").textContent).toBe("Rp 65.000");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("id");
  });

  it("T3: Persists locale across provider re-mounts via localStorage", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");

    const { unmount } = render(
      <I18nProvider>
        <TestConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("current-locale").textContent).toBe("id");
    expect(screen.getByTestId("members-title").textContent).toBe("Manajemen Anggota");

    unmount();

    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    render(
      <I18nProvider>
        <TestConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("current-locale").textContent).toBe("en");
    expect(screen.getByTestId("members-title").textContent).toBe("Member Management");
  });

  it("T4: Formats currency correctly in English vs Indonesian", () => {
    // English mode
    const { unmount } = render(
      <I18nProvider initialLocale="en">
        <TestConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("currency-positive").textContent).toBe("Rp 65,000");
    expect(screen.getByTestId("currency-negative").textContent).toBe("-Rp 15,000");
    expect(screen.getByTestId("currency-zero").textContent).toBe("Rp 0");
    expect(screen.getByTestId("currency-nan").textContent).toBe("Rp 0");

    unmount();

    // Indonesian mode
    render(
      <I18nProvider initialLocale="id">
        <TestConsumer />
      </I18nProvider>
    );

    expect(screen.getByTestId("currency-positive").textContent).toBe("Rp 65.000");
    expect(screen.getByTestId("currency-negative").textContent).toBe("-Rp 15.000");
    expect(screen.getByTestId("currency-zero").textContent).toBe("Rp 0");
    expect(screen.getByTestId("currency-nan").textContent).toBe("Rp 0");
  });

  it("T5: Formats dates accurately according to active locale", () => {
    const { unmount } = render(
      <I18nProvider initialLocale="id">
        <TestConsumer />
      </I18nProvider>
    );
    expect(screen.getByTestId("date-formatted").textContent).toContain("14 Nov 2026");

    unmount();

    render(
      <I18nProvider initialLocale="en">
        <TestConsumer />
      </I18nProvider>
    );
    expect(screen.getByTestId("date-formatted").textContent).toContain("Nov 14, 2026");
  });

  it("T6: Resolves parameter interpolation with {param} and {{param}}", () => {
    render(
      <I18nProvider initialLocale="en">
        <TestConsumer />
      </I18nProvider>
    );
    expect(screen.getByTestId("interpolation").textContent).toBe(
      "Interpolate Alice with 42"
    );
  });

  it("T7: Falls back gracefully to the key itself when key is not found", () => {
    render(
      <I18nProvider initialLocale="en">
        <TestConsumer />
      </I18nProvider>
    );
    expect(screen.getByTestId("fallback-key").textContent).toBe("missing.test.key");
  });

  it("T8: useI18n functions safely without throwing when mounted outside I18nProvider", () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");
    // Rendering directly without I18nProvider
    render(<TestConsumer />);
    expect(screen.getByTestId("current-locale").textContent).toBe("id");
    expect(screen.getByTestId("members-title").textContent).toBe("Manajemen Anggota");
    expect(screen.getByTestId("currency-positive").textContent).toBe("Rp 65.000");
  });
});
