import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/i18n/useI18n";
import { BalanceSheetTab, GeneralLedgerTab, ProfitLossTab, TrialBalanceTab } from "../components/report-tabs";
import { FinanceGate } from "../components/finance-gate";
import { useFinance } from "../hooks/use-finance";

const Reports: React.FC = () => {
  const { t } = useI18n();
  const { tenantId } = useFinance();
  return (
    <Tabs defaultValue="trial-balance">
      <TabsList>
        <TabsTrigger value="trial-balance">{t("finance.reports.trialBalance")}</TabsTrigger>
        <TabsTrigger value="general-ledger">{t("finance.reports.generalLedger")}</TabsTrigger>
        <TabsTrigger value="balance-sheet">{t("finance.reports.balanceSheet")}</TabsTrigger>
        <TabsTrigger value="profit-loss">{t("finance.reports.profitLoss")}</TabsTrigger>
      </TabsList>
      <TabsContent value="trial-balance">
        <TrialBalanceTab tenantId={tenantId} />
      </TabsContent>
      <TabsContent value="general-ledger">
        <GeneralLedgerTab tenantId={tenantId} />
      </TabsContent>
      <TabsContent value="balance-sheet">
        <BalanceSheetTab tenantId={tenantId} />
      </TabsContent>
      <TabsContent value="profit-loss">
        <ProfitLossTab tenantId={tenantId} />
      </TabsContent>
    </Tabs>
  );
};

export const FinanceReportsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.reports.read" title={t("finance.nav.reports")} description={t("finance.links.reports")}>
      <Reports />
    </FinanceGate>
  );
};

export default FinanceReportsPage;
