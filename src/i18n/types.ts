export type Locale = "en" | "id";

export type TranslationValue = string | { [key: string]: TranslationValue };

export interface TranslationDictionary {
  [key: string]: TranslationValue;
}

export interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** An amount in `currency`; the base currency when none is given. */
  formatCurrency: (amount: number, currency?: string) => string;
  formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
}
