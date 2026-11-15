import type { I18nContextType } from "@/i18n/types";

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  e instanceof Error && e.message ? t(e.message) : t("common.somethingWrong");
