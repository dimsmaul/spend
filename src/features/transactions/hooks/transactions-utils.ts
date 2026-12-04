import type { I18nContextType } from "@/i18n/types";
import type { Goal, Wallet } from "@/types";

export const DEFAULT_CATEGORY = "Kuliner";

export const todayISO = () => new Date().toISOString().split("T")[0];

/** "" and the "none" sentinel both mean "no goal". */
export const goalIdOrNull = (goalId: string) => (goalId && goalId !== "none" ? goalId : null);

export const hasGoal = (goalId: string) => Boolean(goalId && goalId !== "none");

export const isGoalAvailable = (goals: Goal[], goalId: string) => goals.some((g) => g.id === goalId);

export const goalIcon = (g: Goal) => g.icon || "🎯";

export const goalRemainingAmount = (g: Goal) => Math.max(0, g.target_amount - g.current_amount);

export const findWallet = (wallets: Wallet[], idOrName: string) =>
  wallets.find((w) => w.id === idOrName || w.name === idOrName) || wallets[0];

export const saveErrorText = (t: I18nContextType["t"], e: unknown) =>
  t("transactions.errSaveFailed", {
    // database errors that are translation keys (multi-currency checks) are shown translated
    message: (e instanceof Error && e.message && t(e.message)) || t("transactions.dbError"),
  });

/** Errors thrown with a dictionary key ("wallets.errors.sameWallet") are translated; anything else is shown as is. */
export const keyedErrorText = (t: I18nContextType["t"], e: unknown) => {
  const message = e instanceof Error ? e.message : "";
  return /^[a-z]+(\.[A-Za-z]+)+$/.test(message) ? t(message) : saveErrorText(t, e);
};
