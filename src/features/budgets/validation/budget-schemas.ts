import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hooks convert the target to a number on submit. */
export const makeBudgetSchema = (t: T) =>
  z.object({
    category: z.string().min(1, t("budget.errors.categoryRequired")),
    target: z.string().min(1, t("budget.errors.targetRequired")),
    category_ids: z.array(z.string()),
  });

export type BudgetValues = z.infer<ReturnType<typeof makeBudgetSchema>>;
