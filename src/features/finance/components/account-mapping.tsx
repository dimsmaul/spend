import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { useSettings, useUpdateSettings } from "../query/queries";
import { MAPPING_KEYS, type Account, type MappingKey, type Settings } from "../types";
import { ErrorAlert, LabeledSelect } from "./fields";
import { accountOptions } from "./helpers";

const NONE = "none";

const Form: React.FC<{ tenantId: string; accounts: Account[]; initial: Settings; canEdit: boolean }> = ({
  tenantId,
  accounts,
  initial,
  canEdit,
}) => {
  const { t } = useI18n();
  const update = useUpdateSettings(tenantId);
  const [values, setValues] = useState<Record<MappingKey, string>>(
    () => Object.fromEntries(MAPPING_KEYS.map((k) => [k, initial[k] ?? NONE])) as Record<MappingKey, string>,
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        update.mutate(Object.fromEntries(MAPPING_KEYS.map((k) => [k, values[k] === NONE ? null : values[k]])));
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {MAPPING_KEYS.map((key) => (
          <LabeledSelect
            key={key}
            label={t(`finance.mapping.${key}`)}
            value={values[key]}
            disabled={!canEdit}
            onChange={(v) => setValues((s) => ({ ...s, [key]: v }))}
            options={[{ value: NONE, label: t("finance.mapping.notSet") }, ...accountOptions(accounts, values[key])]}
          />
        ))}
      </div>
      <ErrorAlert error={update.error} />
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={update.isPending} className="gap-1.5">
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {update.isSuccess ? t("finance.saved") : t("common.save")}
          </Button>
        </div>
      )}
    </form>
  );
};

/** Which account each automatic posting (invoices, bills, tax) uses. */
export const AccountMapping: React.FC<{ tenantId: string; accounts: Account[]; canEdit: boolean }> = ({
  tenantId,
  accounts,
  canEdit,
}) => {
  const { t } = useI18n();
  const settings = useSettings(tenantId);
  return (
    <Card data-testid="account-mapping">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("finance.mapping.title")}</CardTitle>
        <CardDescription className="text-xs">{t("finance.mapping.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ErrorAlert error={settings.error} />
        {/* remount on fresh settings from the server */}
        {settings.data && (
          <Form key={JSON.stringify(settings.data)} tenantId={tenantId} accounts={accounts} initial={settings.data} canEdit={canEdit} />
        )}
      </CardContent>
    </Card>
  );
};
