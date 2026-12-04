import React from "react";
import { Repeat, PauseCircle, PlayCircle, Trash2, Pencil } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";
import type { RecurringRule } from "../types";

interface RecurringRuleCardProps {
  rule: RecurringRule;
  /** TRANSFER rules: name of the destination wallet (the list only embeds the source) */
  toWalletName?: string | null;
  /** The wallet's currency; the base currency when not given. */
  currency?: string;
  toggleDisabled: boolean;
  deleteDisabled?: boolean;
  onToggle: (rule: RecurringRule) => void;
  onEdit: (rule: RecurringRule) => void;
  onDelete: (rule: RecurringRule) => void;
}

export const RecurringRuleCard: React.FC<RecurringRuleCardProps> = ({
  rule: r,
  toWalletName,
  currency,
  toggleDisabled,
  deleteDisabled,
  onToggle,
  onEdit,
  onDelete,
}) => {
  const { t, formatCurrency } = useI18n();
  const isActive = !r.is_paused;
  const label = isActive ? t("recurring.pause") : t("recurring.resume");

  return (
    <Card className={`p-4 space-y-2 ${isActive ? "" : "opacity-70"}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted text-muted-foreground">
            <Repeat className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold text-sm">{r.name}</h4>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                {r.category}
              </Badge>
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {t(`recurring.intervals.${r.interval}`)}
              </Badge>
              {!isActive && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                  {t("common.paused")}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span>
                {r.type === "TRANSFER"
                  ? t("recurring.transferLine", { from: r.wallet_name || "-", to: toWalletName || "-" })
                  : t("recurring.walletLine", { name: r.wallet_name || "-" })}
              </span>
              <span>•</span>
              <span>{t("recurring.dueLine", { date: r.next_due_date })}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <span className="text-sm font-bold mr-2">{formatCurrency(r.amount, currency)}</span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => onToggle(r)}
            disabled={toggleDisabled}
            data-testid={`recurring-toggle-${r.id}`}
            aria-label={label}
            title={label}
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            {isActive ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={() => onEdit(r)}
            aria-label={t("recurring.editAria", { name: r.name })}
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={deleteDisabled}
            onClick={() => onDelete(r)}
            aria-label={t("recurring.deleteAria", { name: r.name })}
            className="size-8 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
};
