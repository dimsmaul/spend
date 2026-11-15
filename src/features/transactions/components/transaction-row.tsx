import React from "react";
import { ArrowDownLeft, ArrowUpRight, Loader2, Pencil, Target, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction } from "@/types";
import { SignedAmount } from "@/components/signed-amount";

interface TransactionRowProps {
  tx: Transaction;
  onEdit: (tx: Transaction) => void;
  onDelete: (txId: string) => void;
  isDeleting?: boolean;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({ tx, onEdit, onDelete, isDeleting }) => {
  const { t } = useI18n();

  return (
    <div
      data-testid={`tx-row-${tx.id}`}
      onClick={() => onEdit(tx)}
      className="flex items-center justify-between py-3 px-3 gap-3 cursor-pointer hover:bg-muted/40 transition-colors group"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/40 bg-white/30 dark:border-white/10 dark:bg-white/5">
          {tx.type === "INCOME" ? (
            <ArrowDownLeft className="h-4 w-4 text-foreground" />
          ) : (
            <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{tx.description}</p>
          <div className="flex items-center flex-wrap gap-2 text-xs text-muted-foreground mt-0.5">
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal shrink-0">
              {tx.category}
            </Badge>
            <span className="truncate">{tx.wallet_name}</span>
            <span>•</span>
            <span className="shrink-0">{tx.date}</span>
            {tx.goal_name && (
              <Badge
                variant="secondary"
                className="text-[10px] px-1.5 py-0 font-normal shrink-0 gap-1 bg-primary/10 text-primary border-primary/20"
              >
                <Target className="h-3 w-3" />
                <span>{tx.goal_name}</span>
              </Badge>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right text-sm font-semibold">
          <SignedAmount type={tx.type} amount={tx.amount} />
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            title={t("transactions.editTx")}
            aria-label={t("transactions.editTx")}
            onClick={(e) => {
              e.stopPropagation();
              onEdit(tx);
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:bg-destructive/10"
            title={t("transactions.deleteTx")}
            aria-label={t("transactions.deleteTx")}
            disabled={isDeleting}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(tx.id);
            }}
          >
            {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
};
