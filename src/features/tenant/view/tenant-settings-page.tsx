import React from "react";
import { Navigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/i18n/useI18n";
import * as svc from "@/lib/services";
import { GeneralTab } from "../components/general-tab";
import { MembersTab } from "../components/members-tab";
import { RolesTab } from "../components/roles-tab";
import { useTenantAccess } from "../hooks/use-tenant-access";

const Settings: React.FC = () => {
  const { t } = useI18n();
  const { active, can, isLoading } = useTenantAccess();

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (!active) {
    return (
      <p data-testid="tenant-none" className="text-sm text-muted-foreground">
        {t("tenant.noneActive")}
      </p>
    );
  }

  const showMembers = can("tenant.members.read") || can("tenant.members.manage");
  const showRoles = can("tenant.roles.manage") || can("tenant.members.read");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{active.name}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("tenant.subtitle")}</p>
      </div>
      {/* keyed by company: switching company starts again on General */}
      <Tabs key={active.id} defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">{t("tenant.tabGeneral")}</TabsTrigger>
          {showMembers && <TabsTrigger value="members">{t("tenant.tabMembers")}</TabsTrigger>}
          {showRoles && <TabsTrigger value="roles">{t("tenant.tabRoles")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="general">
          <GeneralTab tenantId={active.id} />
        </TabsContent>
        {showMembers && (
          <TabsContent value="members">
            <MembersTab tenantId={active.id} />
          </TabsContent>
        )}
        {showRoles && (
          <TabsContent value="roles">
            <RolesTab tenantId={active.id} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

/** /tenant/settings. Without the tenant service there is nothing here, so it goes home. */
export const TenantSettingsPage: React.FC = () => (svc.tenantEnabled ? <Settings /> : <Navigate to="/" replace />);

export default TenantSettingsPage;
