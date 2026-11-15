import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction } from "@/types";
import { RowsSkeleton } from "@/components/list-skeleton";
import { TransactionRow } from "./transaction-row";

interface TransactionListProps {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (txId: string) => void;
  isDeleting?: (txId: string) => boolean;
  loading?: boolean;
}

export const TransactionList: React.FC<TransactionListProps> = ({ transactions, onEdit, onDelete, isDeleting, loading }) => {
  const { t } = useI18n();

  return (
    <Card className="py-(--card-spacing) border-none ring-0 shadow-none bg-transparent">
      <CardContent className="px-(--card-spacing) space-y-4">
        <div className="overflow-hidden rounded-lg border bg-card divide-y divide-border">
          {loading ? (
            <RowsSkeleton count={8} />
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">{t("transactions.emptyFilter")}</div>
          ) : (
            transactions.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} onEdit={onEdit} onDelete={onDelete} isDeleting={isDeleting?.(tx.id)} />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
};
