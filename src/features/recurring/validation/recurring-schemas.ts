import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hooks convert to numbers on submit. */
export const makeRecurringSchema = (t: T, hasWallets: boolean) =>
  z.object({
    name: z.string().trim().min(1, t("recurring.errors.nameRequired")),
    amount: z.string().refine((v) => Number(v) > 0, t("recurring.errors.invalidAmount")),
    category: z.string(),
    type: z.enum(["EXPENSE", "INCOME"]),
    interval: z.enum(["MONTHLY", "WEEKLY", "YEARLY"]),
    wallet_id: z.string().min(1, t(hasWallets ? "recurring.errors.walletRequired" : "recurring.errors.noWallet")),
    next_due_date: z.string(),
  });

export type RecurringFormValues = z.infer<ReturnType<typeof makeRecurringSchema>>;
