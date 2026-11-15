import React from "react";
import { Pencil, Trash2, ChevronRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import type { EditableBudget } from "../hooks/use-edit-budget-form";

interface BudgetCardProps {
  budget: { id: string; category: string; target: number; spent: number; category_ids?: string[] };
  onOpen: (id: string) => void;
  onEdit: (b: EditableBudget) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
  deleting?: boolean;
}

export const BudgetCard: React.FC<BudgetCardProps> = ({ budget: b, onOpen, onEdit, onDelete, deleting = false }) => {
  const { t, formatCurrency } = useI18n();
  const pct = b.target > 0 ? Math.round((b.spent / b.target) * 100) : 0;
  const isOver = b.spent > b.target;

  return (
    <Card
      className="space-y-3 p-4 cursor-pointer hover:border-primary/50 transition-colors"
      onClick={() => onOpen(b.id)}
    >
      <div className="flex justify-between items-start">
        <div>
          <h3 className="font-semibold text-base flex items-center gap-1.5">
            {b.category}
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground opacity-70" />
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t("budget.usedOf", {
              spent: formatCurrency(b.spent),
              target: formatCurrency(b.target),
            })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={isOver ? "destructive" : "secondary"}>
            {pct}%
          </Badge>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(b);
            }}
            aria-label={t("budget.editAria", { name: b.category })}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            onClick={(e) => onDelete(b.id, e)}
            disabled={deleting}
            aria-label={t("budget.deleteAria", { name: b.category })}
          >
            {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      <Progress value={Math.min(pct, 100)} className="h-2" />

      <div className="flex justify-between items-center text-xs text-muted-foreground pt-1">
        <span>
          {isOver
            ? t("budget.overBy", { amount: formatCurrency(b.spent - b.target) })
            : t("budget.left", { amount: formatCurrency(b.target - b.spent) })}
        </span>
        <span className="text-primary hover:underline">{t("budget.viewDetails")}</span>
      </div>
    </Card>
  );
};
