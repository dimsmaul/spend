import React from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { ErrorAlert } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { useFinance, useMoney } from "../hooks/use-finance";
import { FINANCE_LINKS } from "../links";
import { useAccounts, useFiscalYears, useProfitLoss, useSetup } from "../query/queries";

const SetupCard: React.FC<{ tenantId: string; canManage: boolean }> = ({ tenantId, canManage }) => {
  const { t } = useI18n();
  const setup = useSetup(tenantId);
  return (
    <Card data-testid="setup-card">
      <CardHeader>
        <CardTitle className="text-base">{t("finance.overview.setupTitle")}</CardTitle>
        <CardDescription>{t("finance.overview.setupDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ErrorAlert error={setup.error} />
        {canManage ? (
          <Button size="sm" className="gap-1.5" disabled={setup.isPending} onClick={() => setup.mutate()}>
            {setup.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("finance.overview.setupButton")}
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">{t("finance.overview.setupNoAccess")}</p>
        )}
      </CardContent>
    </Card>
  );
};

const Overview: React.FC = () => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const { tenantId, can } = useFinance();
  const accounts = useAccounts(tenantId);
  const canJournals = can("finance.journals.read");
  const canReports = can("finance.reports.read");
  const years = useFiscalYears(tenantId, canJournals);
  const [today] = React.useState(() => new Date().toISOString().slice(0, 10));
  const year = Number(today.slice(0, 4));
  const profit = useProfitLoss(tenantId, `${year}-01-01`, `${year}-12-31`, canReports && !!accounts.data?.items.length);

  if (accounts.error) return <ErrorAlert error={accounts.error} />;
  if (!accounts.data) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (accounts.data.items.length === 0) return <SetupCard tenantId={tenantId} canManage={can("finance.accounts.manage")} />;

  const fiscal = years.data?.items.find((fy) => fy.start_date <= today && today <= fy.end_date);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {canJournals && (
          <Card data-testid="fiscal-year-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("finance.overview.fiscalYear")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {years.data &&
                (fiscal ? (
                  <p>
                    <span className="font-medium">{fiscal.name}</span>{" "}
                    <span className="text-muted-foreground">
                      {formatDate(fiscal.start_date)} - {formatDate(fiscal.end_date)} ({t(`finance.fy.status_${fiscal.status}`)})
                    </span>
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    {t("finance.overview.noFiscalYear")}{" "}
                    <Link className="underline" to="/finance/fiscal-years">
                      {t("finance.nav.fiscalYears")}
                    </Link>
                  </p>
                ))}
            </CardContent>
          </Card>
        )}
        {canReports && (
          <Card data-testid="profit-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t("finance.overview.profitTitle", { year })}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <ErrorAlert error={profit.error} />
              {profit.data && (
                <>
                  <p className="flex justify-between">
                    <span>{t("finance.accountType.REVENUE")}</span>
                    <span className="tabular-nums">{money(profit.data.revenue.total)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>{t("finance.accountType.EXPENSE")}</span>
                    <span className="tabular-nums">{money(profit.data.expense.total)}</span>
                  </p>
                  <p className="flex justify-between font-semibold">
                    <span>{t("finance.reports.net")}</span>
                    <span className="tabular-nums" data-testid="profit-net">{money(profit.data.net)}</span>
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="finance-links">
        {FINANCE_LINKS.filter((l) => can(l.permission)).map(({ path, label, description, icon: Icon }) => (
          <Link key={path} to={path} className="rounded-xl border p-4 transition-colors hover:bg-accent">
            <Icon className="mb-2 h-5 w-5 text-muted-foreground" />
            <p className="font-medium">{t(label)}</p>
            <p className="text-xs text-muted-foreground">{t(description)}</p>
          </Link>
        ))}
      </div>
    </>
  );
};

export const FinanceOverviewPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.accounts.read" title={t("finance.nav.overview")} description={t("finance.overview.subtitle")}>
      <Overview />
    </FinanceGate>
  );
};

export default FinanceOverviewPage;
