import React from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Pencil, Repeat, Target, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction } from "@/types";
import { SignedAmount } from "@/components/signed-amount";

interface TransactionRowProps {
  tx: Transaction;
  onEdit: (tx: Transaction) => void;
  onDelete: (txId: string) => void;
  isDeleting?: boolean;
  /** name of the destination wallet, for a transfer */
  toWalletName?: string;
  onMakeRecurring?: (tx: Transaction) => void;
  /** offered on expenses and incomes only */
  onConvertToTransfer?: (tx: Transaction) => void;
  /** Select mode: a click ticks the row instead of opening it. */
  selection?: { selected: boolean; onToggle: (id: string, on: boolean) => void };
}

export const TransactionRow: React.FC<TransactionRowProps> = ({
  tx,
  onEdit,
  onDelete,
  isDeleting,
  toWalletName,
  onMakeRecurring,
  onConvertToTransfer,
  selection,
}) => {
  const { t } = useI18n();

  return (
    <div
      data-testid={`tx-row-${tx.id}`}
      onClick={() => (selection ? selection.onToggle(tx.id, !selection.selected) : onEdit(tx))}
      className="flex items-center justify-between py-3 px-3 gap-3 cursor-pointer hover:bg-muted/40 transition-colors group"
    >
      <div className="flex items-center gap-3 min-w-0">
        {selection && (
          <span onClick={(e) => e.stopPropagation()} className="flex">
            <Checkbox
              checked={selection.selected}
              onCheckedChange={(checked) => selection.onToggle(tx.id, checked === true)}
              aria-label={t("transactions.bulk.selectRow")}
              data-testid={`tx-select-${tx.id}`}
            />
          </span>
        )}
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted">
          {tx.type === "INCOME" ? (
            <ArrowDownLeft className="h-4 w-4 text-foreground" />
          ) : tx.type === "TRANSFER" ? (
            <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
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
            <span className="truncate">
              {tx.type === "TRANSFER"
                ? t("transactions.transferFromTo", { from: tx.wallet_name || "-", to: toWalletName || "-" })
                : tx.wallet_name}
            </span>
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
          <SignedAmount type={tx.type} amount={tx.amount} currency={tx.currency} />
        </div>
        {!selection && <RowActionsMenu
          testId={`tx-actions-${tx.id}`}
          actions={[
            { label: t("transactions.editTx"), icon: Pencil, onSelect: () => onEdit(tx), testId: `tx-edit-${tx.id}` },
            ...(onMakeRecurring
              ? [{ label: t("transactions.makeRecurring"), icon: Repeat, onSelect: () => onMakeRecurring(tx), testId: `tx-recurring-${tx.id}` }]
              : []),
            ...(onConvertToTransfer && tx.type !== "TRANSFER"
              ? [{ label: t("transactions.convertToTransfer"), icon: ArrowLeftRight, onSelect: () => onConvertToTransfer(tx), testId: `tx-convert-${tx.id}` }]
              : []),
            {
              label: t("transactions.deleteTx"),
              icon: Trash2,
              onSelect: () => onDelete(tx.id),
              destructive: true,
              disabled: isDeleting,
              busy: isDeleting,
              testId: `tx-delete-${tx.id}`,
            },
          ]}
        />}
      </div>
    </div>
  );
};
