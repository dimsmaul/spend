import React, { useState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/i18n/useI18n";
import { LabeledSelect } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { ExportTab, PpnTab, WithholdingTab } from "../components/tax-tabs";
import { useFinance } from "../hooks/use-finance";

const Tax: React.FC = () => {
  const { t, locale } = useI18n();
  const { tenantId } = useFinance();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const period = { year, month };
  const validYear = Number.isInteger(year) && year >= 2000 && year <= 2100;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <LabeledSelect
          label={t("finance.tax.month")}
          value={String(month)}
          onChange={(v) => setMonth(Number(v))}
          className="w-44"
          options={Array.from({ length: 12 }, (_, i) => ({
            value: String(i + 1),
            label: new Date(2000, i, 1).toLocaleString(locale === "id" ? "id-ID" : "en-US", { month: "long" }),
          }))}
        />
        <Field className="w-28">
          <FieldLabel htmlFor="tax-year" className="text-xs font-medium text-muted-foreground">
            {t("finance.tax.year")}
          </FieldLabel>
          <Input id="tax-year" type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </Field>
      </div>
      {!validYear ? (
        <p className="text-sm text-destructive">{t("finance.errors.invalid_year")}</p>
      ) : (
        <Tabs defaultValue="ppn">
          <TabsList>
            <TabsTrigger value="ppn">{t("finance.tax.tabPpn")}</TabsTrigger>
            <TabsTrigger value="withholding">{t("finance.tax.tabWithholding")}</TabsTrigger>
            <TabsTrigger value="export">{t("finance.tax.tabExport")}</TabsTrigger>
          </TabsList>
          <TabsContent value="ppn">
            <PpnTab tenantId={tenantId} period={period} />
          </TabsContent>
          <TabsContent value="withholding">
            <WithholdingTab tenantId={tenantId} period={period} />
          </TabsContent>
          <TabsContent value="export">
            <ExportTab tenantId={tenantId} period={period} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export const TaxPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.tax.read" title={t("finance.nav.tax")} description={t("finance.links.tax")}>
      <Tax />
    </FinanceGate>
  );
};

export default TaxPage;
