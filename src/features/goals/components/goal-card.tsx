import React from "react";
import { Landmark, Pencil, Trash2, PiggyBank } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Wallet } from "@/types";

interface GoalCardProps {
  goal: Goal;
  connectedWallets: Wallet[];
  pct: number;
  remaining: number;
  isComplete: boolean;
  deleteDisabled?: boolean;
  onDeposit: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}

export const GoalCard: React.FC<GoalCardProps> = ({
  goal: g,
  connectedWallets,
  pct,
  remaining,
  isComplete,
  deleteDisabled,
  onDeposit,
  onEdit,
  onDelete,
}) => {
  const { t, formatCurrency } = useI18n();

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="text-2xl p-2 rounded-md border bg-muted">{g.icon || "🎯"}</span>
          <div>
            <h3 className="font-semibold text-sm">{g.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {g.deadline ? t("goals.deadlineLine", { date: g.deadline }) : t("goals.noDeadline")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Badge variant={isComplete ? "default" : "secondary"}>{isComplete ? t("goals.reached") : `${pct}%`}</Badge>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground"
            onClick={() => onEdit(g)}
            aria-label={t("goals.editAria", { name: g.name })}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            disabled={deleteDisabled}
            onClick={() => onDelete(g)}
            aria-label={t("goals.deleteAria", { name: g.name })}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Connected Wallets */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[11px] text-muted-foreground">{t("goals.walletsLabel")}</span>
        {connectedWallets.length === 0 ? (
          <span className="text-[11px] text-muted-foreground italic">{t("goals.notConnected")}</span>
        ) : (
          connectedWallets.map((w) => (
            <Badge key={w.id} variant="outline" className="text-[10px] px-1.5 py-0 gap-1 font-normal">
              <Landmark className="h-2.5 w-2.5" />
              <span>{w.name}</span>
            </Badge>
          ))
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{t("goals.savedLine", { amount: formatCurrency(g.current_amount) })}</span>
          <span>{t("goals.targetLine", { amount: formatCurrency(g.target_amount) })}</span>
        </div>
        <Progress value={pct} className="h-2" />
        {g.current_amount < 0 && <p className="text-[11px] text-destructive">{t("goals.borrowedHint")}</p>}
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
          <span>{t("goals.remainingLine", { amount: formatCurrency(remaining) })}</span>
          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2 gap-1" onClick={() => onDeposit(g)}>
            <PiggyBank className="h-3 w-3" /> {t("goals.deposit.button")}
          </Button>
        </div>
      </div>
    </Card>
  );
};
