import React from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

type Type = "EXPENSE" | "INCOME" | "TRANSFER";

interface TransactionTypeToggleProps {
  value: Type;
  onChange: (value: Type) => void;
  /** adds a Transfer option (recurring forms); transaction forms convert to a transfer through their own dialog */
  withTransfer?: boolean;
}

/** Expense / Income (/ Transfer) switch shared by the transaction and recurring forms. */
export const TransactionTypeToggle: React.FC<TransactionTypeToggleProps> = ({ value, onChange, withTransfer }) => {
  const { t } = useI18n();
  const options: Array<[Type, string]> = [
    ["EXPENSE", t("common.expense")],
    ["INCOME", t("common.income")],
    ...(withTransfer ? ([["TRANSFER", t("common.transfer")]] as Array<[Type, string]>) : []),
  ];
  return (
    <div className={`grid gap-2 ${withTransfer ? "grid-cols-3" : "grid-cols-2"}`}>
      {options.map(([type, label]) => (
        <Button
          key={type}
          type="button"
          variant={value === type ? "default" : "outline"}
          size="sm"
          onClick={() => onChange(type)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
};
