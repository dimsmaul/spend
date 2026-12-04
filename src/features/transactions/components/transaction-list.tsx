import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction, Wallet } from "@/types";
import { RowsSkeleton } from "@/components/list-skeleton";
import { TransactionRow } from "./transaction-row";

interface TransactionListProps {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (txId: string) => void;
  isDeleting?: (txId: string) => boolean;
  loading?: boolean;
  /** to show a transfer's destination by name */
  wallets?: Wallet[];
  onMakeRecurring?: (tx: Transaction) => void;
  onConvertToTransfer?: (tx: Transaction) => void;
  /** Select mode: rows show a checkbox and a click ticks them. */
  selection?: { isSelected: (id: string) => boolean; toggle: (ids: string[], on: boolean) => void };
}

export const TransactionList: React.FC<TransactionListProps> = ({
  transactions,
  onEdit,
  onDelete,
  isDeleting,
  loading,
  wallets,
  onMakeRecurring,
  onConvertToTransfer,
  selection,
}) => {
  const { t } = useI18n();

  return (
    // no inset of its own: the list lines up with the page header and filters on both sides
    <Card className="gap-0 py-0 border-none ring-0 shadow-none bg-transparent">
      <CardContent className="space-y-4 px-0">
        <div className="overflow-hidden rounded-xl border bg-card divide-y divide-border">
          {loading ? (
            <RowsSkeleton count={8} />
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">{t("transactions.emptyFilter")}</div>
          ) : (
            transactions.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                onEdit={onEdit}
                onDelete={onDelete}
                isDeleting={isDeleting?.(tx.id)}
                toWalletName={wallets?.find((w) => w.id === tx.to_wallet_id)?.name}
                onMakeRecurring={onMakeRecurring}
                onConvertToTransfer={onConvertToTransfer}
                selection={
                  selection && { selected: selection.isSelected(tx.id), onToggle: (id, on) => selection.toggle([id], on) }
                }
              />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
};
