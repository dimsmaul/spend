import React, { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/i18n/useI18n";
import { downloadText } from "../download";
import { useMoney } from "../hooks/use-finance";
import * as api from "../query/api";
import { usePpn, useWithholding } from "../query/queries";
import type { PpnRow, WhtSide, WhtType } from "../types";
import { ErrorAlert, LabeledSelect } from "./fields";
import { num } from "./helpers";

export interface Period {
  year: number;
  month: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

const RowsTable: React.FC<{ title: string; rows: PpnRow[]; total: number; testId: string }> = ({ title, rows, total, testId }) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  return (
    <Card data-testid={testId}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("finance.tax.document")}</TableHead>
              <TableHead>{t("finance.journals.date")}</TableHead>
              <TableHead>{t("finance.tax.party")}</TableHead>
              <TableHead>{t("finance.tax.npwp")}</TableHead>
              <TableHead className={num}>{t("finance.tax.dpp")}</TableHead>
              <TableHead className={num}>{t("finance.tax.ppn")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.invoice_id ?? r.bill_id}>
                <TableCell>{r.number}</TableCell>
                <TableCell>{formatDate(r.date)}</TableCell>
                <TableCell>{r.contact_name}</TableCell>
                <TableCell>{r.npwp}</TableCell>
                <TableCell className={num}>{money(r.dpp)}</TableCell>
                <TableCell className={num}>{money(r.ppn)}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground">
                  {t("finance.tax.none")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={5}>{t("finance.total")}</TableCell>
              <TableCell className={num} data-testid={`${testId}-total`}>{money(total)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  );
};

export const PpnTab: React.FC<{ tenantId: string; period: Period }> = ({ tenantId, period }) => {
  const { t } = useI18n();
  const money = useMoney();
  const ppn = usePpn(tenantId, period.year, period.month);
  const r = ppn.data;

  return (
    <div className="space-y-4">
      <ErrorAlert error={ppn.error} />
      {r && (
        <>
          <RowsTable testId="ppn-output" title={t("finance.tax.output")} rows={r.output} total={r.total_output} />
          <RowsTable testId="ppn-input" title={t("finance.tax.input")} rows={r.input} total={r.total_input} />
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-4 text-base font-semibold" data-testid="ppn-net">
              <span>{r.net >= 0 ? t("finance.tax.netPayable") : t("finance.tax.netOverpaid")}</span>
              <span className="tabular-nums" data-testid="ppn-net-amount">{money(Math.abs(r.net))}</span>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export const WithholdingTab: React.FC<{ tenantId: string; period: Period }> = ({ tenantId, period }) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const [type, setType] = useState<WhtType>("PPH23");
  const [side, setSide] = useState<WhtSide>("withheld_by_us");
  const wht = useWithholding(tenantId, period.year, period.month, type, side);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <LabeledSelect
          label={t("finance.tax.whtType")}
          value={type}
          onChange={(v) => setType(v as WhtType)}
          className="w-48"
          options={[
            { value: "PPH23", label: t("finance.tax.type_PPH23") },
            { value: "PPH4_2", label: t("finance.tax.type_PPH4_2") },
          ]}
        />
        <LabeledSelect
          label={t("finance.tax.whtSide")}
          value={side}
          onChange={(v) => setSide(v as WhtSide)}
          className="w-64"
          options={[
            { value: "withheld_by_us", label: t("finance.tax.side_withheld_by_us") },
            { value: "withheld_from_us", label: t("finance.tax.side_withheld_from_us") },
          ]}
        />
      </div>
      <p className="text-xs text-muted-foreground" data-testid="wht-base-note">{t("finance.tax.baseNote")}</p>
      <ErrorAlert error={wht.error} />
      {wht.data && (
        <Card>
          <CardContent className="pt-4">
            <Table data-testid="wht-table">
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.journals.date")}</TableHead>
                  <TableHead>{t("finance.tax.document")}</TableHead>
                  <TableHead>{t("finance.tax.party")}</TableHead>
                  <TableHead>{t("finance.tax.npwp")}</TableHead>
                  <TableHead className={num}>{t("finance.tax.base")}</TableHead>
                  <TableHead className={num}>{t("finance.tax.rate")}</TableHead>
                  <TableHead className={num}>{t("finance.tax.withheld")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wht.data.items.map((r) => (
                  <TableRow key={r.payment_id}>
                    <TableCell>{formatDate(r.date)}</TableCell>
                    <TableCell>{r.document_number}</TableCell>
                    <TableCell>{r.contact_name}</TableCell>
                    <TableCell>{r.npwp ?? r.nik}</TableCell>
                    <TableCell className={num}>{money(r.base)}</TableCell>
                    <TableCell className={num}>{`${+(Number(r.rate) * 100).toFixed(4)}%`}</TableCell>
                    <TableCell className={num}>{money(r.amount)}</TableCell>
                  </TableRow>
                ))}
                {wht.data.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-muted-foreground">
                      {t("finance.tax.none")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              <TableFooter>
                {/* base is deliberately not summed: a partly paid document repeats it on every payment */}
                <TableRow>
                  <TableCell colSpan={6}>{t("finance.total")}</TableCell>
                  <TableCell className={num} data-testid="wht-total">{money(wht.data.total)}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export const ExportTab: React.FC<{ tenantId: string; period: Period }> = ({ tenantId, period }) => {
  const { t } = useI18n();
  const [type, setType] = useState<WhtType>("PPH23");
  const [busy, setBusy] = useState<"efaktur" | "bupot" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const stamp = `${period.year}-${pad(period.month)}`;

  const run = async (kind: "efaktur" | "bupot") => {
    setBusy(kind);
    setError(null);
    try {
      const text = await api.exportCsv(tenantId, kind, period.year, period.month, kind === "bupot" ? type : undefined);
      downloadText(kind === "efaktur" ? `efaktur-${stamp}.csv` : `bupot-${type.toLowerCase()}-${stamp}.csv`, text);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Alert data-testid="coretax-note" className="p-3 text-sm">
        {t("finance.tax.coretaxNote")}
      </Alert>
      <ErrorAlert error={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("finance.tax.efaktur")}</CardTitle>
            <CardDescription className="text-xs">{t("finance.tax.efakturDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button size="sm" className="gap-1.5" disabled={busy !== null} onClick={() => run("efaktur")}>
              {busy === "efaktur" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {t("finance.tax.downloadEfaktur", { file: `efaktur-${stamp}.csv` })}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("finance.tax.bupot")}</CardTitle>
            <CardDescription className="text-xs">{t("finance.tax.bupotDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <LabeledSelect
              label={t("finance.tax.whtType")}
              value={type}
              onChange={(v) => setType(v as WhtType)}
              options={[
                { value: "PPH23", label: t("finance.tax.type_PPH23") },
                { value: "PPH4_2", label: t("finance.tax.type_PPH4_2") },
              ]}
            />
            <Button size="sm" className="gap-1.5" disabled={busy !== null} onClick={() => run("bupot")}>
              {busy === "bupot" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {t("finance.tax.downloadBupot", { file: `bupot-${type.toLowerCase()}-${stamp}.csv` })}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
