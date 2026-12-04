import React from "react";
import { useI18n } from "@/i18n/useI18n";

interface SignedAmountProps {
  type: string;
  amount: number;
  /** The amount's currency; the base currency when not given. */
  currency?: string;
  className?: string;
}

/** A transaction amount with its sign: income "+…" in green, everything else "-…" in red. */
export const SignedAmount: React.FC<SignedAmountProps> = ({ type, amount, currency, className = "" }) => {
  const { formatCurrency } = useI18n();
  const income = type === "INCOME";
  return (
    <span className={`${income ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"} ${className}`}>
      {income ? "+" : "-"}
      {formatCurrency(amount, currency)}
    </span>
  );
};
