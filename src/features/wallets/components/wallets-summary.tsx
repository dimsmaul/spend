import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";

interface WalletsSummaryProps {
  totalBalance: number;
  count: number;
  bankCount: number;
  ewalletCount: number;
}

export const WalletsSummary: React.FC<WalletsSummaryProps> = ({ totalBalance, count, bankCount, ewalletCount }) => {
  const { t, formatCurrency } = useI18n();

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription className="text-xs">{t("wallets.totalLiquid")}</CardDescription>
        <CardTitle className="text-3xl font-bold">{formatCurrency(totalBalance)}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          {t("wallets.spread", { count, banks: bankCount, ewallets: ewalletCount })}
        </p>
      </CardContent>
    </Card>
  );
};
