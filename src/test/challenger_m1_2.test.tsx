import React from "react";
import { describe, it, expect, beforeEach, afterEach, afterAll } from "bun:test";
import { render, screen, act } from "@testing-library/react";
import {
  I18nProvider,
  LOCALE_STORAGE_KEY,
  getStoredLocale,
  formatCurrencyValue,
  formatDateValue,
  resolveTranslation,
  interpolateParams,
  dictionaries,
} from "@/i18n/I18nContext";
import { useI18n } from "@/i18n/useI18n";
import { useLocaleStore } from "@/stores/localeStore";
import { en } from "@/i18n/translations/en";
import { id } from "@/i18n/translations/id";
import type { Locale } from "@/i18n/types";

// Consumer Component for Context Testing
function TestHarnessConsumer({
  tKey = "common.save",
  tParams,
  currencyAmount = 15000,
  dateInput = "2026-11-14T10:00:00Z",
  dateOptions,
}: {
  tKey?: string;
  tParams?: Record<string, string | number>;
  currencyAmount?: number;
  dateInput?: Date | string;
  dateOptions?: Intl.DateTimeFormatOptions;
}) {
  const { locale, setLocale, t, formatCurrency, formatDate } = useI18n();

  return (
    <div data-testid="test-harness">
      <span data-testid="active-locale">{locale}</span>
      <span data-testid="t-output">{t(tKey, tParams)}</span>
      <span data-testid="currency-output">{formatCurrency(currencyAmount)}</span>
      <span data-testid="date-output">{formatDate(dateInput, dateOptions)}</span>
      <button data-testid="toggle-en-btn" onClick={() => setLocale("en")}>
        Set EN
      </button>
      <button data-testid="toggle-id-btn" onClick={() => setLocale("id")}>
        Set ID
      </button>
    </div>
  );
}

describe("Empirical Challenger Suite: i18n Subsystem (challenger_m1_2)", () => {
  beforeEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  afterAll(() => {
    // Restore legacy test environment invariant
    localStorage.setItem(LOCALE_STORAGE_KEY, "id");
  });

  // =========================================================================
  // SUITE 1: Default Locale & Hydration
  // =========================================================================
  describe("Suite 1: Default Locale & Storage Hydration", () => {
    it("1.1 Fresh session (empty localStorage) defaults strictly to 'en'", () => {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
      expect(getStoredLocale()).toBe("en");

      render(
        <I18nProvider>
          <TestHarnessConsumer />
        </I18nProvider>
      );

      expect(screen.getByTestId("active-locale").textContent).toBe("en");
      expect(screen.getByTestId("t-output").textContent).toBe("Save");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15,000");
    });

    it("1.2 Stored 'id' in localStorage hydrates initial state to 'id'", () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "id");
      expect(getStoredLocale()).toBe("id");

      render(
        <I18nProvider>
          <TestHarnessConsumer />
        </I18nProvider>
      );

      expect(screen.getByTestId("active-locale").textContent).toBe("id");
      expect(screen.getByTestId("t-output").textContent).toBe("Simpan");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15.000");
    });

    it("1.3 initialLocale prop overrides localStorage on mount", () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "id");

      render(
        <I18nProvider initialLocale="en">
          <TestHarnessConsumer />
        </I18nProvider>
      );

      expect(screen.getByTestId("active-locale").textContent).toBe("en");
      expect(screen.getByTestId("t-output").textContent).toBe("Save");
    });
  });

  // =========================================================================
  // SUITE 2: Corrupted, Invalid, and Hostile localStorage Values
  // =========================================================================
  describe("Suite 2: Corrupted & Invalid localStorage Values", () => {
    const invalidStorageValues = [
      "",
      " ",
      "  id  ",
      "en-US",
      "en_US",
      "id-ID",
      "fr",
      "de",
      "es",
      "zh",
      "ja",
      "EN",
      "ID",
      "En",
      "Id",
      "null",
      "undefined",
      "0",
      "1",
      "true",
      "false",
      "NaN",
      "{}",
      '{"locale":"id"}',
      "[object Object]",
      "<script>alert(1)</script>",
    ];

    for (const val of invalidStorageValues) {
      it(`2.1 Invalid localStorage value "${val}" safely falls back to "en"`, () => {
        localStorage.setItem(LOCALE_STORAGE_KEY, val);
        expect(getStoredLocale()).toBe("en");

        const { unmount } = render(
          <I18nProvider>
            <TestHarnessConsumer />
          </I18nProvider>
        );

        expect(screen.getByTestId("active-locale").textContent).toBe("en");
        unmount();
      });
    }

    it("2.2 Survives localStorage access throwing SecurityError (incognito mode)", () => {
      const originalGetItem = localStorage.getItem.bind(localStorage);
      localStorage.getItem = () => {
        throw new DOMException("The operation is insecure", "SecurityError");
      };

      try {
        expect(getStoredLocale()).toBe("en");

        render(
          <I18nProvider>
            <TestHarnessConsumer />
          </I18nProvider>
        );

        expect(screen.getByTestId("active-locale").textContent).toBe("en");
      } finally {
        localStorage.getItem = originalGetItem;
      }
    });

    it("2.3 Survives setLocale when localStorage.setItem throws QuotaExceededError", () => {
      const originalSetItem = localStorage.setItem.bind(localStorage);
      localStorage.setItem = () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      };

      try {
        render(
          <I18nProvider initialLocale="en">
            <TestHarnessConsumer />
          </I18nProvider>
        );

        expect(screen.getByTestId("active-locale").textContent).toBe("en");

        // Clicking toggle should update React state smoothly without unhandled exception
        act(() => {
          screen.getByTestId("toggle-id-btn").click();
        });

        expect(screen.getByTestId("active-locale").textContent).toBe("id");
        expect(screen.getByTestId("t-output").textContent).toBe("Simpan");
      } finally {
        localStorage.setItem = originalSetItem;
      }
    });
  });

  // =========================================================================
  // SUITE 3: Dynamic Switching & Bi-directional Persistence
  // =========================================================================
  describe("Suite 3: Dynamic Switching & Persistence", () => {
    it("3.1 Dynamic switching updates state, dictionary, formatting, and localStorage", () => {
      const { unmount } = render(
        <I18nProvider>
          <TestHarnessConsumer />
        </I18nProvider>
      );

      // Initially EN
      expect(screen.getByTestId("active-locale").textContent).toBe("en");
      expect(screen.getByTestId("t-output").textContent).toBe("Save");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15,000");

      // Switch to ID
      act(() => {
        screen.getByTestId("toggle-id-btn").click();
      });

      expect(screen.getByTestId("active-locale").textContent).toBe("id");
      expect(screen.getByTestId("t-output").textContent).toBe("Simpan");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15.000");
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("id");

      // Switch back to EN
      act(() => {
        screen.getByTestId("toggle-en-btn").click();
      });

      expect(screen.getByTestId("active-locale").textContent).toBe("en");
      expect(screen.getByTestId("t-output").textContent).toBe("Save");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15,000");
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");

      unmount();
    });

    it("3.2 Re-mounting I18nProvider preserves persisted locale from prior session", () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "id");

      const { unmount } = render(
        <I18nProvider>
          <TestHarnessConsumer />
        </I18nProvider>
      );

      expect(screen.getByTestId("active-locale").textContent).toBe("id");
      expect(screen.getByTestId("t-output").textContent).toBe("Simpan");
      unmount();
    });
  });

  // =========================================================================
  // SUITE 4: formatCurrency Edge Cases
  // =========================================================================
  describe("Suite 4: formatCurrency Boundary & Edge Cases", () => {
    it("4.1 Handles zero and negative zero correctly", () => {
      expect(formatCurrencyValue(0, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(-0, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(0, "id")).toBe("Rp 0");
      expect(formatCurrencyValue(-0, "id")).toBe("Rp 0");
    });

    it("4.2 Formats standard positive and negative amounts", () => {
      expect(formatCurrencyValue(1500000, "en")).toBe("Rp 1,500,000");
      expect(formatCurrencyValue(-1500000, "en")).toBe("-Rp 1,500,000");
      expect(formatCurrencyValue(1500000, "id")).toBe("Rp 1.500.000");
      expect(formatCurrencyValue(-1500000, "id")).toBe("-Rp 1.500.000");
    });

    it("4.3 Rounds floating point amounts properly", () => {
      // Positive rounding
      expect(formatCurrencyValue(1234.49, "en")).toBe("Rp 1,234");
      expect(formatCurrencyValue(1234.5, "en")).toBe("Rp 1,235");
      expect(formatCurrencyValue(1234.5, "id")).toBe("Rp 1.235");

      // Negative rounding
      expect(formatCurrencyValue(-1234.49, "en")).toBe("-Rp 1,234");
      expect(formatCurrencyValue(-1234.6, "en")).toBe("-Rp 1,235");
      expect(formatCurrencyValue(-1234.6, "id")).toBe("-Rp 1.235");

      // Near zero floats
      expect(formatCurrencyValue(0.4, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(-0.4, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(-0.6, "en")).toBe("-Rp 1");
    });

    it("4.4 Defensively sanitizes NaN, null, undefined, strings, and non-numbers", () => {
      expect(formatCurrencyValue(NaN, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(NaN, "id")).toBe("Rp 0");
      expect(formatCurrencyValue("not-a-number" as any, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(null as any, "en")).toBe("Rp 0");
      expect(formatCurrencyValue(undefined as any, "en")).toBe("Rp 0");
      expect(formatCurrencyValue({} as any, "en")).toBe("Rp 0");
      expect(formatCurrencyValue("5000" as any, "en")).toBe("Rp 5,000");
    });

    it("4.5 Survives extreme numbers without throwing", () => {
      expect(formatCurrencyValue(1e12, "en")).toBe("Rp 1,000,000,000,000");
      expect(formatCurrencyValue(1e12, "id")).toBe("Rp 1.000.000.000.000");
      expect(formatCurrencyValue(Number.MAX_SAFE_INTEGER, "en")).toContain("Rp");
      expect(formatCurrencyValue(Infinity, "en")).toBe("Rp ∞");
      expect(formatCurrencyValue(-Infinity, "en")).toBe("-Rp ∞");
    });
  });

  // =========================================================================
  // SUITE 5: formatDate Edge Cases
  // =========================================================================
  describe("Suite 5: formatDate Boundary & Edge Cases", () => {
    it("5.1 Returns empty string for empty / falsy values", () => {
      expect(formatDateValue("", "en")).toBe("");
      expect(formatDateValue(null as any, "en")).toBe("");
      expect(formatDateValue(undefined as any, "en")).toBe("");
    });

    it("5.2 Handles invalid date inputs without throwing", () => {
      expect(formatDateValue("invalid-date-string", "en")).toBe("invalid-date-string");
      expect(formatDateValue(new Date("invalid"), "en")).toBe("");
    });

    it("5.3 Formats dates correctly with locale distinction", () => {
      const dateStr = "2026-10-15T00:00:00Z";
      const formattedEn = formatDateValue(dateStr, "en");
      const formattedId = formatDateValue(dateStr, "id");

      // Oct 15, 2026 (EN) vs 15 Okt 2026 (ID)
      expect(formattedEn).toContain("Oct");
      expect(formattedEn).toContain("2026");
      expect(formattedId).toContain("Okt");
      expect(formattedId).toContain("2026");
    });

    it("5.4 Supports custom DateTimeFormat options and handles invalid options safely", () => {
      const date = new Date("2026-08-17T00:00:00Z");
      const monthLongEn = formatDateValue(date, "en", { month: "long" });
      const monthLongId = formatDateValue(date, "id", { month: "long" });

      expect(monthLongEn).toBe("August");
      expect(monthLongId).toBe("Agustus");

      // Hostile invalid timeZone option should be caught by try/catch and not throw
      const badOptionResult = formatDateValue("2026-08-17", "en", {
        timeZone: "Invalid/TimeZone_Foo_Bar",
      });
      expect(badOptionResult).toBe("2026-08-17");
    });
  });

  // =========================================================================
  // SUITE 6: Translation Resolution & Parameter Interpolation
  // =========================================================================
  describe("Suite 6: Translation Resolution & Parameter Interpolation", () => {
    it("6.1 Resolves nested dot-notated paths accurately", () => {
      expect(resolveTranslation(en, "nav.budget")).toBe("Budget");
      expect(resolveTranslation(id, "nav.budget")).toBe("Budget");
      expect(resolveTranslation(en, "members.title")).toBe("Member Management");
      expect(resolveTranslation(id, "members.title")).toBe("Manajemen Anggota");
    });

    it("6.2 Missing keys return undefined in resolveTranslation and fallback to key string in t()", () => {
      expect(resolveTranslation(en, "missing.key")).toBeUndefined();

      render(
        <I18nProvider initialLocale="en">
          <TestHarnessConsumer tKey="custom.missing.path" />
        </I18nProvider>
      );

      expect(screen.getByTestId("t-output").textContent).toBe("custom.missing.path");
    });

    it("6.3 Calling t() on intermediate object node returns key string rather than [object Object]", () => {
      render(
        <I18nProvider initialLocale="en">
          <TestHarnessConsumer tKey="nav" />
        </I18nProvider>
      );

      // 'nav' is an object { dashboard: ..., budget: ... }, not a string
      expect(screen.getByTestId("t-output").textContent).toBe("nav");
    });

    it("6.4 Prototype pollution keys resolve safely without throwing or exposing Object prototypes", () => {
      expect(resolveTranslation(en, "toString")).toBeUndefined();
      expect(resolveTranslation(en, "constructor")).toBeUndefined();
      expect(resolveTranslation(en, "__proto__")).toBeUndefined();

      render(
        <I18nProvider initialLocale="en">
          <TestHarnessConsumer tKey="toString" />
        </I18nProvider>
      );
      expect(screen.getByTestId("t-output").textContent).toBe("toString");
    });

    it("6.5 Parameter interpolation handles both {key} and {{key}} syntaxes", () => {
      const template = "User {name} has {{count}} unread messages in {box}";
      const interpolated = interpolateParams(template, {
        name: "Alice",
        count: 5,
        box: "inbox",
      });
      expect(interpolated).toBe("User Alice has 5 unread messages in inbox");
    });

    it("6.6 Parameter interpolation preserves numeric zero and empty string values", () => {
      const template = "Balance: {balance}, Tag: '{tag}'";
      const result = interpolateParams(template, { balance: 0, tag: "" });
      expect(result).toBe("Balance: 0, Tag: ''");
    });

    it("6.7 Parameter interpolation handles special regex chars ($&, $', $1) safely in values", () => {
      const template = "Price is {price} and formula is {calc}";
      const result = interpolateParams(template, {
        price: "$100",
        calc: "$& + $1 + $'",
      });
      expect(result).toBe("Price is $100 and formula is $& + $1 + $'");
    });

    it("6.8 Preserves unprovided template tokens without crashing", () => {
      const template = "Hello {name}, your token is {token} and code {{code}}";
      const result = interpolateParams(template, { name: "Bob" });
      expect(result).toBe("Hello Bob, your token is {token} and code {{code}}");
    });

    it("6.9 Handles null and undefined params safely", () => {
      const template = "Hello {name}";
      expect(interpolateParams(template, undefined)).toBe("Hello {name}");
      expect(interpolateParams(template, null as any)).toBe("Hello {name}");
    });
  });

  // =========================================================================
  // SUITE 7: Standalone useI18n outside Provider
  // =========================================================================
  describe("Suite 7: Safe Fallback when useI18n is called outside I18nProvider", () => {
    it("7.1 Renders and executes completely safely without throwing when mounted outside provider", () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "id");

      // Render directly with NO <I18nProvider> wrapper
      render(<TestHarnessConsumer />);

      expect(screen.getByTestId("active-locale").textContent).toBe("id");
      expect(screen.getByTestId("t-output").textContent).toBe("Simpan");
      expect(screen.getByTestId("currency-output").textContent).toBe("Rp 15.000");
    });

    it("7.2 setLocale outside provider does not crash and updates localStorage", () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, "en");
      // The locale lives in a global zustand store that is read from localStorage once, so re-seed it.
      useLocaleStore.setState({ locale: getStoredLocale() });

      // Render outside provider
      render(<TestHarnessConsumer />);

      expect(screen.getByTestId("active-locale").textContent).toBe("en");

      act(() => {
        screen.getByTestId("toggle-id-btn").click();
      });

      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("id");
    });
  });

  // =========================================================================
  // SUITE 8: Dictionary Key Parity Oracle
  // =========================================================================
  describe("Suite 8: Comprehensive Dictionary Key Parity Oracle", () => {
    function extractLeafKeys(obj: any, prefix = ""): string[] {
      let keys: string[] = [];
      for (const k of Object.keys(obj)) {
        const val = obj[k];
        const path = prefix ? `${prefix}.${k}` : k;
        if (typeof val === "object" && val !== null) {
          keys = keys.concat(extractLeafKeys(val, path));
        } else {
          keys.push(path);
        }
      }
      return keys;
    }

    it("8.1 English and Indonesian dictionaries have 100% key parity with non-empty strings", () => {
      const enKeys = new Set(extractLeafKeys(en));
      const idKeys = new Set(extractLeafKeys(id));

      const missingInId = [...enKeys].filter((k) => !idKeys.has(k));
      const missingInEn = [...idKeys].filter((k) => !enKeys.has(k));

      expect(missingInId).toEqual([]);
      expect(missingInEn).toEqual([]);
      expect(enKeys.size).toBeGreaterThanOrEqual(90);

      // Verify all leaf values are non-empty strings
      for (const k of enKeys) {
        const enVal = resolveTranslation(en, k);
        const idVal = resolveTranslation(id, k);
        expect(typeof enVal).toBe("string");
        expect(enVal!.trim().length).toBeGreaterThan(0);
        expect(typeof idVal).toBe("string");
        expect(idVal!.trim().length).toBeGreaterThan(0);
      }
    });

    it("8.2 Required navigation and shell translation keys exist in both dictionaries", () => {
      const requiredKeys = [
        "nav.dashboard",
        "nav.budget",
        "nav.transactions",
        "nav.calendar",
        "nav.inbox",
        "nav.wallets",
        "nav.debts",
        "nav.goals",
        "nav.recurring",
        "nav.reports",
        "nav.advisor",
        "nav.members",
        "nav.profile",
        "members.title",
        "members.subtitle",
        "common.save",
        "common.cancel",
        "common.delete",
        "common.edit",
        "common.add",
        "common.approve",
        "common.pause",
        "common.resume",
        "common.language",
        "common.english",
        "common.indonesian",
        "common.switchLanguage",
      ];

      for (const k of requiredKeys) {
        expect(resolveTranslation(en, k)).toBeDefined();
        expect(resolveTranslation(id, k)).toBeDefined();
      }
    });
  });
});
