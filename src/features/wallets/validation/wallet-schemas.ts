import { z } from "zod";
import type { I18nContextType } from "@/i18n/types";

type T = I18nContextType["t"];

/** Form fields are strings (what inputs hold); the hooks convert to numbers on submit. */

/** One schema for both the create and the edit wallet form. */
export const makeWalletSchema = (t: T) =>
  z.object({
    institutionCode: z.string(),
    type: z.enum(["BANK", "E_WALLET", "CASH", "INVESTMENT"]),
    name: z.string().trim().min(1, t("wallets.form.errors.nameRequired")),
    accountNumber: z.string().refine((v) => {
      const acc = v.trim();
      return !acc || (/^[0-9\s-]+$/.test(acc) && acc.length <= 32);
    }, t("wallets.form.errors.accountInvalid")),
    balance: z
      .string()
      .refine((v) => v.trim() === "" || Number.isFinite(Number(v)), t("wallets.form.errors.balanceInvalid")),
    /** Chosen when the wallet is created; empty is the base currency. */
    currency: z.string().optional(),
  });

export const makeTransferSchema = (t: T) =>
  z
    .object({
      from: z.string(),
      to: z.string(),
      amount: z.string(),
      /** Only used between wallets of different currencies. */
      toAmount: z.string(),
      fee: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.from && v.from === v.to) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: t("wallets.errors.sameWallet") });
      } else if (!(Number(v.amount) > 0) || !v.from || !v.to) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: t("wallets.errors.invalidAmount") });
      }
    });

export const linkGoalsSchema = z.object({ goal_ids: z.array(z.string()) });

export type WalletFormValues = z.infer<ReturnType<typeof makeWalletSchema>>;
export type TransferValues = z.infer<ReturnType<typeof makeTransferSchema>>;
export type LinkGoalsValues = z.infer<typeof linkGoalsSchema>;
