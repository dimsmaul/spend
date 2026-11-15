import { useMemo } from "react";
import { formatCurrencyValue, formatDateValue, translate } from "./core";
import { useLocaleStore } from "@/stores/localeStore";
import type { I18nContextType } from "./types";

/** Thin selector over the locale store. Works anywhere: no provider needed. */
export function useI18n(): I18nContextType {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  return useMemo<I18nContextType>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      formatCurrency: (amount) => formatCurrencyValue(amount, locale),
      formatDate: (date, options) => formatDateValue(date, locale, options),
    }),
    [locale, setLocale]
  );
}
