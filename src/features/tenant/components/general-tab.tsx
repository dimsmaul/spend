import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n/useI18n";
import { useErrorText } from "../hooks/use-error-text";
import { useTenantAccess } from "../hooks/use-tenant-access";
import { useTenant, useUpdateTenant } from "../query/queries";
import { TenantProfileForm } from "./tenant-profile-form";

export const GeneralTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { can } = useTenantAccess();
  const tenant = useTenant(tenantId);
  const update = useUpdateTenant(tenantId);
  const canEdit = can("tenant.settings.manage");

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t("tenant.generalTitle")}</CardTitle>
        <CardDescription className="text-xs">
          {canEdit ? t("tenant.generalDesc") : t("tenant.generalReadOnly")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tenant.error && <p className="text-sm text-destructive">{errorText(tenant.error)}</p>}
        {tenant.data && (
          <TenantProfileForm
            // remount on a fresh copy from the server
            key={`${tenant.data.id}:${tenant.data.updated_at}`}
            idPrefix="tenant-general"
            initial={tenant.data}
            disabled={!canEdit}
            pending={update.isPending}
            error={update.error ? errorText(update.error) : null}
            submitLabel={update.isSuccess ? t("tenant.saved") : t("common.save")}
            onSubmit={(values) => update.mutate(values)}
          />
        )}
      </CardContent>
    </Card>
  );
};
