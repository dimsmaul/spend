import { useTenantAccess } from "@/features/tenant";
import { useI18n } from "@/i18n/useI18n";

/** The active company's id ("" without one) and permission check. Pages sit inside <FinanceGate>, so the id is set. */
export function useFinance() {
  const { active, can } = useTenantAccess();
  return { tenantId: active?.id ?? "", can };
}

/** Turns a finance service error code into text in the current language, with a generic fallback. */
export function useFinanceErrorText() {
  const { t } = useI18n();
  return (error: unknown) => {
    const code = error instanceof Error ? error.message : String(error ?? "");
    const key = `finance.errors.${code}`;
    const text = t(key);
    return text === key ? t("finance.errors.unknown", { code }) : text;
  };
}

/** Rupiah text for a service amount (numbers, or numeric strings). */
export function useMoney() {
  const { formatCurrency } = useI18n();
  return (amount: number | string | null | undefined) => formatCurrency(Number(amount ?? 0), "IDR");
}
