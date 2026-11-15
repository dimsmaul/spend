import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";
import { normalizePrice } from "../receipt";

type T = I18nContextType["t"];

/** All form fields are strings (what inputs hold); the hooks convert to numbers on submit. */

const validAmount = (v: string) => {
  const n = normalizePrice(v);
  return !isNaN(n) && n > 0;
};

export const makeCreateTransactionSchema = (t: T) =>
  z.object({
    type: z.enum(["EXPENSE", "INCOME"]),
    amount: z.string().refine(validAmount, t("transactions.errAmountInvalid")),
    description: z.string().min(1, t("transactions.errStoreEmpty")),
    date: z.string(),
    category: z.string(),
    wallet_id: z.string(),
    goal_id: z.string(),
  });

export const makeEditTransactionSchema = (t: T) =>
  z.object({
    type: z.enum(["EXPENSE", "INCOME"]),
    amount: z.string().refine(validAmount, t("transactions.errAmountInvalid")),
    description: z.string(),
    date: z.string(),
    category: z.string(),
    wallet_id: z.string(),
    goal_id: z.string(),
  });

export const makeScanReviewSchema = (t: T) =>
  z.object({
    store_name: z.string().refine((v) => v.trim().length > 0, t("transactions.errStoreEmpty")),
    total: z.string().refine(validAmount, t("transactions.errAmountInvalid")),
    date: z.string(),
    category: z.string(),
    wallet_id: z.string(),
    goal_id: z.string(),
  });

export type CreateTransactionValues = z.infer<ReturnType<typeof makeCreateTransactionSchema>>;
export type EditTransactionValues = z.infer<ReturnType<typeof makeEditTransactionSchema>>;
export type ScanReviewValues = z.infer<ReturnType<typeof makeScanReviewSchema>>;
