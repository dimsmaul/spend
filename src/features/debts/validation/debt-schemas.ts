import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** All form fields are strings (what inputs hold); the hooks convert to numbers on submit. */

export const makeCreateDebtSchema = (t: T) =>
  z.object({
    type: z.enum(["RECEIVABLE", "PAYABLE"]),
    person_name: z.string().trim().min(1, t("debts.errors.nameRequired")),
    amount: z.string().refine((v) => Number(v) > 0, t("debts.errors.invalidAmount")),
    wallet_id: z.string().min(1, t("debts.errors.noWallet")),
    due_date: z.string(),
    notes: z.string(),
  });

export const makeEditDebtSchema = (t: T) =>
  z.object({
    person_name: z.string().trim().min(1, t("debts.errors.nameRequired")),
    due_date: z.string(),
    notes: z.string(),
  });

export const makePayDebtSchema = (t: T, remaining: number) =>
  z.object({
    amount: z
      .string()
      .refine((v) => Number(v) > 0, t("debts.errors.invalidAmount"))
      .refine((v) => Number(v) <= remaining, t("debts.errors.exceedsRemaining")),
    wallet_id: z.string().min(1, t("debts.errors.walletRequired")),
    note: z.string(),
  });

export type CreateDebtValues = z.infer<ReturnType<typeof makeCreateDebtSchema>>;
export type EditDebtValues = z.infer<ReturnType<typeof makeEditDebtSchema>>;
export type PayDebtValues = z.infer<ReturnType<typeof makePayDebtSchema>>;
