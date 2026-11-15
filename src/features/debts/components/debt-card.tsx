import React from "react";
import { ArrowUpRight, ArrowDownLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n/useI18n";
import { debtPaidPercent } from "../query/debts";
import { remainingOf } from "../hooks/debt-utils";
import type { Debt } from "../types";

interface DebtCardProps {
  debt: Debt;
  busy: boolean;
  onPay: (debt: Debt) => void;
  onSettle: (debt: Debt) => void;
  onEdit: (debt: Debt) => void;
  onDelete: (debt: Debt) => void;
}

export const DebtCard: React.FC<DebtCardProps> = ({ debt: d, busy, onPay, onSettle, onEdit, onDelete }) => {
  const { t, formatCurrency } = useI18n();
  const remaining = remainingOf(d);
  const paid = d.amount - remaining;
  const isLunas = remaining === 0;
  const pct = debtPaidPercent(d.amount, remaining);

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
            {d.type === "RECEIVABLE" ? (
              <ArrowDownLeft className="h-4 w-4 text-foreground" />
            ) : (
              <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold text-sm">{d.person_name}</h4>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                {d.type === "RECEIVABLE" ? t("debts.badgeReceivable") : t("debts.badgePayable")}
              </Badge>
              {isLunas ? (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  {t("debts.settledBadge")}
                </Badge>
              ) : d.status === "PARTIALLY_PAID" ? (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  {t("debts.partialBadge")}
                </Badge>
              ) : null}
            </div>
            {d.notes && <p className="text-xs text-muted-foreground mt-0.5">{d.notes}</p>}
            {d.wallet_name && (
              <p className="text-xs text-muted-foreground mt-0.5">{t("debts.walletLine", { name: d.wallet_name })}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 text-right">
          <div className="mr-2">
            <span className="text-xs text-muted-foreground block">{t("debts.remainingBalance")}</span>
            <span className={`text-sm font-bold ${isLunas ? "line-through text-muted-foreground" : ""}`}>
              {formatCurrency(remaining)}
            </span>
          </div>
          {!isLunas && (
            <>
              <Button size="sm" variant="outline" onClick={() => onPay(d)} className="text-xs">
                {t("debts.payInstallment")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => onSettle(d)} disabled={busy} className="text-xs">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("debts.settle")}
              </Button>
            </>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={() => onEdit(d)}
            aria-label={t("debts.editAria", { name: d.person_name })}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(d)}
            disabled={busy}
            aria-label={t("debts.deleteAria", { name: d.person_name })}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      <div className="space-y-1 pt-1">
        <Progress value={pct} className="h-1.5" />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{t("debts.paidOf", { paid: formatCurrency(paid), total: formatCurrency(d.amount) })}</span>
          <span>{t("debts.dueDate", { date: d.due_date })}</span>
        </div>
      </div>
    </Card>
  );
};
