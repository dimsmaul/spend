import React from "react";
import type { Locale } from "./types";
import { getStoredLocale } from "./core";
import { useLocaleStore } from "@/stores/localeStore";

export * from "./core";

export interface I18nProviderProps {
  children: React.ReactNode;
  initialLocale?: Locale;
}

/**
 * Locale now lives in a zustand store (stores/localeStore), so no provider is required.
 * This component only seeds the store on mount from `initialLocale` or localStorage; it is
 * kept so tests (and callers) can still pin a locale for a subtree.
 */
export const I18nProvider: React.FC<I18nProviderProps> = ({ children, initialLocale }) => {
  const seeded = React.useRef(false);
  if (!seeded.current) {
    seeded.current = true;
    useLocaleStore.setState({ locale: initialLocale ?? getStoredLocale() });
  }
  return <>{children}</>;
};
