import { INDONESIAN_INSTITUTIONS } from "@/constants/banks";
import type { I18nContextType } from "@/i18n/types";
import type { WalletType } from "@/types";
import type { WalletFormValues } from "../validation/wallet-schemas";
import type { WalletFormResult } from "../types";

export const DEFAULT_WALLET_FORM: WalletFormValues = {
  institutionCode: "bca",
  type: "BANK",
  name: "",
  accountNumber: "",
  balance: "",
  currency: "",
};

export function institutionToType(code: string): WalletType {
  const inst = INDONESIAN_INSTITUTIONS.find((i) => i.code === code);
  if (code === "cash") return "CASH";
  return inst?.types.includes("E-WALLET") ? "E_WALLET" : "BANK";
}

export function walletTypeIcon(type: WalletType | string): string {
  return type === "BANK" ? "Landmark" : type === "E_WALLET" ? "Smartphone" : "Banknote";
}

/** Find the institution a wallet name most likely belongs to (used to prefill the edit form). */
export function matchInstitutionCode(walletName: string, type?: WalletType): string {
  const lower = walletName.toLowerCase();
  const found = INDONESIAN_INSTITUTIONS.find(
    (i) => i.name.toLowerCase() === lower || lower.includes(i.name.toLowerCase())
  );
  if (found) return found.code;
  return type === "CASH" ? "cash" : "bca";
}

export function toWalletFormResult(values: WalletFormValues): WalletFormResult {
  const acc = values.accountNumber.trim();
  return {
    name: values.name.trim(),
    type: values.type,
    balance: values.balance.trim() === "" ? 0 : Number(values.balance),
    accountNumber: acc || undefined,
    icon: walletTypeIcon(values.type),
  };
}

export const errorText = (t: I18nContextType["t"], e: unknown) =>
  t(e instanceof Error ? e.message : "common.somethingWrong");
