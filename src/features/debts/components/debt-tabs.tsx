import React from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import type { DebtTab } from "../types";

const TABS: Array<[DebtTab, string]> = [
  ["ALL", "debts.tabAll"],
  ["RECEIVABLE", "debts.tabReceivable"],
  ["PAYABLE", "debts.tabPayable"],
  ["PAID", "debts.tabPaid"],
];

interface DebtTabsProps {
  active: DebtTab;
  onChange: (tab: DebtTab) => void;
}

export const DebtTabs: React.FC<DebtTabsProps> = ({ active, onChange }) => {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-1 border-b pb-2">
      {TABS.map(([tab, key]) => (
        <Button
          key={tab}
          variant={active === tab ? "secondary" : "ghost"}
          size="sm"
          onClick={() => onChange(tab)}
          className="text-xs"
        >
          {t(key)}
        </Button>
      ))}
    </div>
  );
};
