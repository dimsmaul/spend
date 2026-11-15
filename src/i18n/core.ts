import type { Locale, TranslationDictionary } from "./types";
import { en } from "./translations/en";
import { id } from "./translations/id";

export const LOCALE_STORAGE_KEY = "spend_locale";
export const DEFAULT_LOCALE: Locale = "en";

export const dictionaries: Record<Locale, TranslationDictionary> = {
  en,
  id,
};

export function getStoredLocale(): Locale {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored === "en" || stored === "id") {
        return stored;
      }
    }
  } catch {
    // Ignore storage read errors (incognito / security restriction)
  }
  return DEFAULT_LOCALE;
}

export function resolveTranslation(
  dict: TranslationDictionary,
  path: string
): string | undefined {
  if (!dict) return undefined;
  if (typeof dict[path] === "string") return dict[path] as string;

  const segments = path.split(".");
  let current: any = dict;
  for (const segment of segments) {
    if (current === undefined || current === null) return undefined;
    current = current[segment];
  }
  return typeof current === "string" ? current : undefined;
}

export function interpolateParams(
  text: string,
  params?: Record<string, string | number>
): string {
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}|\{(\w+)\}/g, (_, k1, k2) => {
    const k = k1 || k2;
    return params[k] !== undefined
      ? String(params[k])
      : k1
        ? `{{${k1}}}`
        : `{${k2}}`;
  });
}

export function formatCurrencyValue(amount: number, locale: Locale): string {
  const raw = Number(amount);
  const num = isNaN(raw) ? 0 : Math.round(raw);
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  const formattedNumber = absNum.toLocaleString(locale === "id" ? "id-ID" : "en-US");
  return isNegative ? `-Rp ${formattedNumber}` : `Rp ${formattedNumber}`;
}

export function formatDateValue(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return "";
  try {
    const d = typeof date === "string" ? new Date(date) : date;
    if (isNaN(d.getTime())) {
      return typeof date === "string" ? date : "";
    }
    const defaultOptions: Intl.DateTimeFormatOptions = {
      day: "numeric",
      month: "short",
      year: "numeric",
    };
    const loc = locale === "id" ? "id-ID" : "en-US";
    return new Intl.DateTimeFormat(loc, options ?? defaultOptions).format(d);
  } catch {
    return typeof date === "string" ? date : "";
  }
}

/** Translate `key` for `locale`, falling back to the default locale, then to the key itself. */
export function translate(
  locale: Locale,
  key: string,
  params?: Record<string, string | number>
): string {
  const activeDict = dictionaries[locale] || dictionaries[DEFAULT_LOCALE];
  let raw = resolveTranslation(activeDict, key);
  if (raw === undefined && locale !== DEFAULT_LOCALE) {
    raw = resolveTranslation(dictionaries[DEFAULT_LOCALE], key);
  }
  return interpolateParams(raw === undefined ? key : raw, params);
}
