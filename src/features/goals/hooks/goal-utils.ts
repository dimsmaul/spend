import type { I18nContextType } from "@/i18n/types";

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  t(e instanceof Error ? e.message : "common.somethingWrong");
