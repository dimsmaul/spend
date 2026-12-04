import React from "react";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { useWalletDetailPage } from "../hooks/use-wallet-detail-page";
import { WalletDetailCard } from "../components/wallet-detail-card";
import { WalletHistory } from "../components/wallet-history";
import { TransactionFilterBar } from "@/features/transactions";

export const WalletDetailPage: React.FC = () => {
  const { t, formatCurrency } = useI18n();
  const page = useWalletDetailPage();
  const { wallet } = page;

  if (page.isLoading) {
    return <div className="py-12 text-center text-muted-foreground">{t("wallets.detail.loading")}</div>;
  }

  if (!wallet) {
    return (
      <div className="space-y-4 py-8 text-center">
        <AlertCircle className="h-10 w-10 text-muted-foreground mx-auto" />
        <h2 className="text-lg font-semibold">{t("wallets.detail.notFoundTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("wallets.detail.notFoundDesc")}</p>
        <Button onClick={page.goBack} variant="outline" className="gap-2">
          <ArrowLeft className="h-4 w-4" /> {t("wallets.detail.backToList")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Back button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={page.goBack} aria-label={t("wallets.detail.backAria")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t("wallets.detail.heading")}</h1>
            <p className="text-sm text-muted-foreground">
              {t("wallets.detail.subtitle", { type: wallet.type, balance: formatCurrency(wallet.balance, wallet.currency) })}
            </p>
          </div>
        </div>
      </div>

      <WalletDetailCard wallet={wallet} connectedGoals={page.connectedGoals} />
      <TransactionFilterBar
        filters={page.txFilters.filters}
        onChange={page.txFilters.setFilters}
        onClear={page.txFilters.clearFilters}
        activeCount={page.txFilters.activeFilters}
        categoryOptions={page.categoryOptions}
      />
      <WalletHistory
        transactions={page.walletTransactions}
        walletId={page.wallet?.id}
        walletCurrency={page.wallet?.currency}
        filtered={page.hasTransactions}
      />
    </div>
  );
};
