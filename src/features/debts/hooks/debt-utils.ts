import type { I18nContextType } from "@/i18n/types";
import type { Debt } from "../types";

export const remainingOf = (d: Debt) => Math.max(0, d.remaining_amount);

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  t(e instanceof Error ? e.message : "common.somethingWrong");
