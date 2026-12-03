import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hook converts the day to a number on submit. */
export const makeCutoffSchema = (t: T) =>
  z.object({
    mode: z.enum(["FIXED_DAY", "LAST_DAY", "LAST_WORKDAY"]),
    day: z.string().refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 31, t("cutoff.errors.day")),
    starts: z.array(
      z.object({
        period: z.string().regex(/^\d{4}-\d{2}$/, t("cutoff.errors.period")),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, t("cutoff.errors.date")),
      })
    ),
  });

export type CutoffValues = z.infer<ReturnType<typeof makeCutoffSchema>>;
