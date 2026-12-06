import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/i18n/useI18n";
import { useMoney } from "../hooks/use-finance";
import {
  useAccounts,
  useBalanceSheet,
  useGeneralLedger,
  useProfitLoss,
  useTrialBalance,
} from "../query/queries";
import type { AccountRef } from "../types";
import { AccountSelect, ErrorAlert, LabeledInput } from "./fields";
import { num } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);
const yearStart = () => `${new Date().getFullYear()}-01-01`;

/** from / to inputs with the current year as the default range. */
function useRange() {
  const [from, setFrom] = useState(yearStart);
  const [to, setTo] = useState(today);
  return { from, to, setFrom, setTo };
}

const RangeInputs: React.FC<ReturnType<typeof useRange>> = ({ from, to, setFrom, setTo }) => {
  const { t } = useI18n();
  return (
    <>
      <LabeledInput id="report-from" type="date" label={t("finance.filters.from")} value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
      <LabeledInput id="report-to" type="date" label={t("finance.filters.to")} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
    </>
  );
};

const label = (a: AccountRef) => `${a.code} ${a.name}`;

export const TrialBalanceTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useI18n();
  const money = useMoney();
  const range = useRange();
  const report = useTrialBalance(tenantId, range.from, range.to);
  const items = report.data?.items ?? [];
  const sum = (key: "opening" | "debit" | "credit" | "closing") => items.reduce((s, r) => s + Number(r[key]), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <RangeInputs {...range} />
      </div>
      <ErrorAlert error={report.error} />
      {report.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.reports.empty")}</p>}
      {items.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <Table data-testid="trial-balance">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.journals.account")}</TableHead>
                  <TableHead className={num}>{t("finance.reports.opening")}</TableHead>
                  <TableHead className={num}>{t("finance.journals.debit")}</TableHead>
                  <TableHead className={num}>{t("finance.journals.credit")}</TableHead>
                  <TableHead className={num}>{t("finance.reports.closing")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((r) => (
                  <TableRow key={r.account.id} data-testid={`tb-${r.account.code}`}>
                    <TableCell>{label(r.account)}</TableCell>
                    <TableCell className={num}>{money(r.opening)}</TableCell>
                    <TableCell className={num}>{money(r.debit)}</TableCell>
                    <TableCell className={num}>{money(r.credit)}</TableCell>
                    <TableCell className={num}>{money(r.closing)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>{t("finance.total")}</TableCell>
                  <TableCell className={num}>{money(sum("opening"))}</TableCell>
                  <TableCell className={num}>{money(sum("debit"))}</TableCell>
                  <TableCell className={num}>{money(sum("credit"))}</TableCell>
                  <TableCell className={num}>{money(sum("closing"))}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export const GeneralLedgerTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const range = useRange();
  const accounts = useAccounts(tenantId);
  const [accountId, setAccountId] = useState("");
  const report = useGeneralLedger(tenantId, accountId, range.from, range.to);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <AccountSelect
          label={t("finance.journals.account")}
          accounts={accounts.data?.items ?? []}
          value={accountId}
          onChange={setAccountId}
          className="w-64"
        />
        <RangeInputs {...range} />
      </div>
      <ErrorAlert error={accounts.error ?? report.error} />
      {!accountId && <p className="text-sm text-muted-foreground">{t("finance.reports.pickAccount")}</p>}
      {report.data && (
        <Card>
          <CardContent className="pt-4">
            <Table data-testid="general-ledger">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.journals.date")}</TableHead>
                  <TableHead>{t("finance.journals.number")}</TableHead>
                  <TableHead>{t("finance.journals.memo")}</TableHead>
                  <TableHead className={num}>{t("finance.journals.debit")}</TableHead>
                  <TableHead className={num}>{t("finance.journals.credit")}</TableHead>
                  <TableHead className={num}>{t("finance.reports.balance")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell colSpan={5}>{t("finance.reports.opening")}</TableCell>
                  <TableCell className={num}>{money(report.data.opening)}</TableCell>
                </TableRow>
                {report.data.items.map((r, i) => (
                  <TableRow key={`${r.entry_id}-${i}`}>
                    <TableCell>{formatDate(r.date)}</TableCell>
                    <TableCell>{r.number}</TableCell>
                    <TableCell>{r.memo ?? r.entry_memo}</TableCell>
                    <TableCell className={num}>{Number(r.debit) ? money(r.debit) : ""}</TableCell>
                    <TableCell className={num}>{Number(r.credit) ? money(r.credit) : ""}</TableCell>
                    <TableCell className={num}>{money(r.balance)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

/** A titled list of accounts with amounts and a total row, shared by the balance sheet and profit & loss. */
const Section: React.FC<{
  title: string;
  rows: { account: AccountRef; value: number }[];
  total: number;
  extras?: { label: string; value: number }[];
  testId: string;
}> = ({ title, rows, total, extras, testId }) => {
  const { t } = useI18n();
  const money = useMoney();
  return (
    <Card data-testid={testId}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.account.id}>
                <TableCell>{label(r.account)}</TableCell>
                <TableCell className={num}>{money(r.value)}</TableCell>
              </TableRow>
            ))}
            {extras?.map((x) => (
              <TableRow key={x.label}>
                <TableCell>{x.label}</TableCell>
                <TableCell className={num}>{money(x.value)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>{t("finance.total")}</TableCell>
              <TableCell className={num} data-testid={`${testId}-total`}>{money(total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
};

export const BalanceSheetTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t, formatDate } = useI18n();
  const [asOf, setAsOf] = useState(today);
  const report = useBalanceSheet(tenantId, asOf);
  const r = report.data;

  return (
    <div className="space-y-4">
      <LabeledInput id="report-as-of" type="date" label={t("finance.reports.asOf")} value={asOf} onChange={(e) => setAsOf(e.target.value)} className="w-40" />
      <ErrorAlert error={report.error} />
      {r && (
        <div className="grid gap-4 md:grid-cols-2">
          <Section
            testId="bs-assets"
            title={t("finance.accountType.ASSET")}
            rows={r.assets.items.map((i) => ({ account: i.account, value: i.balance }))}
            total={r.assets.total}
          />
          <div className="space-y-4">
            <Section
              testId="bs-liabilities"
              title={t("finance.accountType.LIABILITY")}
              rows={r.liabilities.items.map((i) => ({ account: i.account, value: i.balance }))}
              total={r.liabilities.total}
            />
            <Section
              testId="bs-equity"
              title={t("finance.accountType.EQUITY")}
              rows={r.equity.items.map((i) => ({ account: i.account, value: i.balance }))}
              extras={[
                {
                  label: t("finance.reports.retainedProfit", { date: formatDate(r.equity.current_profit_from) }),
                  value: r.equity.retained_profit,
                },
                {
                  label: t("finance.reports.currentProfitFrom", { date: formatDate(r.equity.current_profit_from) }),
                  value: r.equity.current_profit,
                },
              ]}
              total={r.equity.total}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const ProfitLossTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useI18n();
  const money = useMoney();
  const range = useRange();
  const report = useProfitLoss(tenantId, range.from, range.to);
  const r = report.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <RangeInputs {...range} />
      </div>
      <ErrorAlert error={report.error} />
      {r && (
        <div className="space-y-4">
          <Section
            testId="pl-revenue"
            title={t("finance.accountType.REVENUE")}
            rows={r.revenue.items.map((i) => ({ account: i.account, value: i.amount }))}
            total={r.revenue.total}
          />
          <Section
            testId="pl-expense"
            title={t("finance.accountType.EXPENSE")}
            rows={r.expense.items.map((i) => ({ account: i.account, value: i.amount }))}
            total={r.expense.total}
          />
          <p className="text-right text-base font-semibold" data-testid="pl-net">
            {t("finance.reports.net")}: <span className="tabular-nums">{money(r.net)}</span>
          </p>
        </div>
      )}
    </div>
  );
};
