import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ArrowDownLeft, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import { SignedAmount } from "@/components/signed-amount";

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  /** Shown when the list is empty. */
  emptyText: string;
}

export const RecentTransactionsCard: React.FC<RecentTransactionsCardProps> = ({ transactions, emptyText }) => {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">{t("dashboard.recentTitle")}</CardTitle>
          <CardDescription>{t("dashboard.recentDesc")}</CardDescription>
        </div>
        <Link to="/transactions">
          <Button variant="ghost" size="sm" className="text-xs">
            {t("dashboard.viewAll")} <ChevronRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        {transactions.length === 0 ? (
          <div className="py-6 text-center text-muted-foreground text-sm">{emptyText}</div>
        ) : (
          transactions.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between py-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted">
                  {tx.type === "INCOME" ? (
                    <ArrowDownLeft className="h-4 w-4 text-foreground" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-none truncate">{tx.description}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1 truncate">
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal shrink-0">
                      {tx.category}
                    </Badge>
                    <span className="truncate">{tx.wallet_name}</span>
                    <span>•</span>
                    <span className="shrink-0">{tx.date}</span>
                  </div>
                </div>
              </div>
              <div className="text-right font-medium text-sm shrink-0">
                <SignedAmount type={tx.type} amount={tx.amount} currency={tx.currency} />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
};
