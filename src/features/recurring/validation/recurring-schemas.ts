import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hooks convert to numbers on submit. */
export const makeRecurringSchema = (t: T, hasWallets: boolean) =>
  z
    .object({
      name: z.string().trim().min(1, t("recurring.errors.nameRequired")),
      amount: z.string().refine((v) => Number(v) > 0, t("recurring.errors.invalidAmount")),
      category: z.string(),
      type: z.enum(["EXPENSE", "INCOME", "TRANSFER"]),
      interval: z.enum(["MONTHLY", "WEEKLY", "YEARLY"]),
      wallet_id: z.string().min(1, t(hasWallets ? "recurring.errors.walletRequired" : "recurring.errors.noWallet")),
      next_due_date: z.string(),
      /** TRANSFER only ("" otherwise): destination wallet and the fee paid on top of the amount */
      to_wallet_id: z.string(),
      admin_fee: z.string().refine((v) => v === "" || Number(v) >= 0, t("recurring.errors.invalidFee")),
    })
    .superRefine((v, ctx) => {
      if (v.type !== "TRANSFER") return;
      if (!v.to_wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: t("recurring.errors.toWalletRequired") });
      } else if (v.to_wallet_id === v.wallet_id) {
        ctx.addIssue({ code: "custom", path: ["to_wallet_id"], message: t("recurring.errors.sameWallet") });
      }
    });

export type RecurringFormValues = z.infer<ReturnType<typeof makeRecurringSchema>>;
