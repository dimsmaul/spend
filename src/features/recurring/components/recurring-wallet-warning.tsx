import React from "react";
import { AlertTriangle } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import type { RecurringRule } from "../types";

interface RecurringWalletWarningProps {
  rules: RecurringRule[];
}

export const RecurringWalletWarning: React.FC<RecurringWalletWarningProps> = ({ rules }) => {
  const { t } = useI18n();
  if (rules.length === 0) return null;

  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/50 p-3 text-xs text-destructive">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {t("recurring.walletMissingWarning", {
          count: rules.length,
          names: rules.map((r) => r.name).join(", "),
        })}
      </span>
    </div>
  );
};
