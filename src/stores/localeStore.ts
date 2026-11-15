import { create } from "zustand";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, getStoredLocale } from "@/i18n/core";
import type { Locale } from "@/i18n/types";

interface LocaleState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/** Persisted UI language (same localStorage key as before: `spend_locale`). */
export const useLocaleStore = create<LocaleState>((set) => ({
  locale: getStoredLocale(),
  setLocale: (locale) => {
    set({ locale });
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
      }
    } catch {
      // Ignore storage write errors
    }
  },
}));

export { DEFAULT_LOCALE };
