import React from "react";
import { ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import type { Transaction } from "@/types";
import { SignedAmount } from "@/components/signed-amount";
import { EmptyList } from "@/components/filters";

interface WalletHistoryProps {
  transactions: Transaction[];
  /** The wallet has transactions, the filters hide them all. */
  filtered?: boolean;
}

export const WalletHistory: React.FC<WalletHistoryProps> = ({ transactions, filtered = false }) => {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{t("wallets.detail.history", { count: transactions.length })}</h2>

      {transactions.length === 0 ? (
        <EmptyList filtered={filtered} emptyText={t("wallets.detail.noTransactions")} />
      ) : (
        <div className="divide-y divide-border rounded-lg border bg-card">
          {transactions.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between p-3.5 hover:bg-muted/40 transition-colors">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
                  {tx.type === "INCOME" ? (
                    <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-rose-500" />
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-medium">{tx.description}</h4>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                    <span>{tx.date}</span>
                    <span>•</span>
                    <span>{tx.category}</span>
                    {tx.goal_name && (
                      <>
                        <span>•</span>
                        <span className="text-primary font-medium">🎯 {tx.goal_name}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <SignedAmount type={tx.type} amount={tx.amount} className="text-sm font-semibold" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
