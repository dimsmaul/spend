import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hooks convert to numbers on submit. */

export const makeCreateGoalSchema = (t: T) =>
  z.object({
    emoji: z.string(),
    name: z.string().trim().min(1, t("goals.errors.nameRequired")),
    target_amount: z.string().refine((v) => Number(v) > 0, t("goals.errors.targetRequired")),
    initial_saved: z.string(),
    deadline: z.string(),
    wallet_ids: z.array(z.string()),
  });

export const makeEditGoalSchema = (t: T) => makeCreateGoalSchema(t).omit({ initial_saved: true });

export const makeDepositGoalSchema = (t: T) =>
  z.object({
    amount: z.string().refine((v) => Number(v) > 0, t("goals.errors.invalidAmount")),
  });

export type CreateGoalValues = z.infer<ReturnType<typeof makeCreateGoalSchema>>;
export type EditGoalValues = z.infer<ReturnType<typeof makeEditGoalSchema>>;
export type DepositGoalValues = z.infer<ReturnType<typeof makeDepositGoalSchema>>;
