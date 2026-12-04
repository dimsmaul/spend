import React from "react";
import { useI18n } from "@/i18n/useI18n";

interface SignedAmountProps {
  type: string;
  amount: number;
  /** The amount's currency; the base currency when not given. */
  currency?: string;
  className?: string;
  /** Which way the money moves for the wallet being looked at; a transfer is neutral unless this says so. */
  flow?: "in" | "out";
}

/**
 * A transaction amount with its sign: income "+â€¦" in green, expense "-â€¦" in red. A transfer is neutral
 * (money only moves between the user's wallets) unless `flow` says it is a credit or a debit for one wallet.
 */
export const SignedAmount: React.FC<SignedAmountProps> = ({ type, amount, currency, className = "", flow }) => {
  const { formatCurrency } = useI18n();
  const direction = flow ?? (type === "INCOME" ? "in" : type === "TRANSFER" ? null : "out");
  const color =
    direction === "in"
      ? "text-emerald-600 dark:text-emerald-400"
      : direction === "out"
        ? "text-red-600 dark:text-red-400"
        : "text-muted-foreground";
  return (
    <span className={`${color} ${className}`}>
      {direction === "in" ? "+" : direction === "out" ? "-" : ""}
      {formatCurrency(amount, currency)}
    </span>
  );
};
