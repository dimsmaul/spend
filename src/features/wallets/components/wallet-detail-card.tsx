import React from "react";
import { Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";
import type { Goal, Wallet } from "@/types";
import { WalletTypeIcon } from "./wallet-type-icon";

interface WalletDetailCardProps {
  wallet: Wallet;
  connectedGoals: Goal[];
}

export const WalletDetailCard: React.FC<WalletDetailCardProps> = ({ wallet, connectedGoals }) => {
  const { t, formatCurrency } = useI18n();

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border bg-muted text-muted-foreground">
              <WalletTypeIcon type={wallet.type} className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold">{wallet.name}</CardTitle>
              <CardDescription className="text-xs font-mono">
                {wallet.accountNumber || wallet.account_number || t("wallets.noAccountNumber")}
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline">{wallet.type}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between items-baseline border-t pt-3">
          <span className="text-sm text-muted-foreground">{t("wallets.detail.activeBalance")}</span>
          <span className="text-2xl font-bold">{formatCurrency(wallet.balance, wallet.currency)}</span>
        </div>

        {/* Connected Goals Badges */}
        <div className="border-t pt-3 space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground block">
            {t("wallets.detail.connectedGoals", { count: connectedGoals.length })}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {connectedGoals.length === 0 ? (
              <span className="text-xs text-muted-foreground italic">{t("wallets.detail.noConnectedGoals")}</span>
            ) : (
              connectedGoals.map((g) => (
                <Badge key={g.id} variant="secondary" className="gap-1 text-xs">
                  <Target className="h-3 w-3" />
                  <span>{g.name}</span>
                </Badge>
              ))
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
