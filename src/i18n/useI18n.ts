import { useMemo } from "react";
import { formatCurrencyValue, formatDateValue, translate } from "./core";
import { useLocaleStore } from "@/stores/localeStore";
import { useCurrencyStore } from "@/stores/currencyStore";
import type { I18nContextType } from "./types";

/** Thin selector over the locale store. Works anywhere: no provider needed. */
export function useI18n(): I18nContextType {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const base = useCurrencyStore((s) => s.base);
  const useDecimals = useCurrencyStore((s) => s.useDecimals);

  return useMemo<I18nContextType>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      formatCurrency: (amount, currency) => formatCurrencyValue(amount, locale, currency || base, useDecimals),
      formatDate: (date, options) => formatDateValue(date, locale, options),
    }),
    [locale, setLocale, base, useDecimals]
  );
}
