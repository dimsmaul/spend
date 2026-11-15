import React from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

type Type = "EXPENSE" | "INCOME";

interface TransactionTypeToggleProps {
  value: Type;
  onChange: (value: Type) => void;
}

/** Expense / Income switch shared by the transaction and recurring forms. */
export const TransactionTypeToggle: React.FC<TransactionTypeToggleProps> = ({ value, onChange }) => {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant={value === "EXPENSE" ? "default" : "outline"}
        size="sm"
        onClick={() => onChange("EXPENSE")}
      >
        {t("common.expense")}
      </Button>
      <Button
        type="button"
        variant={value === "INCOME" ? "default" : "outline"}
        size="sm"
        onClick={() => onChange("INCOME")}
      >
        {t("common.income")}
      </Button>
    </div>
  );
};
