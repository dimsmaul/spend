import React, { useState } from "react";
import { Building2, Check, ChevronsUpDown, Mail, Plus, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { useI18n } from "@/i18n/useI18n";
import * as svc from "@/lib/services";
import { useTenantAccess } from "../hooks/use-tenant-access";
import { useAcceptInvitation, useDeclineInvitation } from "../query/queries";
import { useErrorText } from "../hooks/use-error-text";
import { CreateTenantDialog } from "./create-tenant-dialog";

/** Pending company invitations with accept / decline. */
export const PendingInvitations: React.FC = () => {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { invitations, setActive } = useTenantAccess();
  const accept = useAcceptInvitation();
  const decline = useDeclineInvitation();
  const error = accept.error ?? decline.error;
  if (invitations.length === 0) return null;

  return (
    <div data-testid="pending-invitations" className="space-y-2 rounded-md border bg-card p-2 text-xs">
      <p className="flex items-center gap-1.5 font-medium">
        <Mail className="size-3.5" />
        {t("tenant.invitationsTitle")}
      </p>
      {invitations.map((inv) => (
        <div key={inv.id} className="space-y-1.5" data-testid={`invitation-${inv.id}`}>
          <p className="text-muted-foreground">
            {t("tenant.invitedAs", { tenant: inv.tenant_name, role: inv.role_name })}
          </p>
          <div className="flex gap-1.5">
            <Button
              size="xs"
              disabled={accept.isPending || decline.isPending}
              onClick={() => accept.mutate(inv.id, { onSuccess: (r) => setActive(r.tenant_id) })}
            >
              {t("tenant.accept")}
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={accept.isPending || decline.isPending}
              onClick={() => decline.mutate(inv.id)}
            >
              {t("tenant.decline")}
            </Button>
          </div>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-destructive">
          {errorText(error)}
        </p>
      )}
    </div>
  );
};

const Switcher: React.FC = () => {
  const { t } = useI18n();
  const { isMobile, setOpenMobile } = useSidebar();
  const { tenants, active, setActive, invitations } = useTenantAccess();
  const [createOpen, setCreateOpen] = useState(false);
  const pick = (id: string | null) => {
    setActive(id);
    setOpenMobile(false);
  };

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<SidebarMenuButton tooltip={t("tenant.switcher")} data-testid="tenant-switcher" />}
            >
              {active ? <Building2 /> : <User />}
              <span className="truncate">{active?.name ?? t("tenant.personal")}</span>
              {invitations.length > 0 && (
                <span className="size-2 shrink-0 rounded-full bg-primary" aria-label={t("tenant.invitationsTitle")} />
              )}
              <ChevronsUpDown className="ml-auto" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side={isMobile ? "bottom" : "right"} className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-muted-foreground">{t("tenant.switcher")}</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuItem data-testid="tenant-option-personal" onClick={() => pick(null)}>
                <User className="size-4" />
                <span className="flex-1">{t("tenant.personal")}</span>
                {!active && <Check className="size-4" />}
              </DropdownMenuItem>
              {tenants.map((tn) => (
                <DropdownMenuItem key={tn.id} data-testid={`tenant-option-${tn.id}`} onClick={() => pick(tn.id)}>
                  <Building2 className="size-4" />
                  <span className="flex-1 truncate">{tn.name}</span>
                  {active?.id === tn.id && <Check className="size-4" />}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem data-testid="tenant-create" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                <span>{t("tenant.createCompany")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <div className="group-data-[collapsible=icon]:hidden">
        <PendingInvitations />
      </div>
      <CreateTenantDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
};

/** Personal / company switcher for the sidebar. Renders nothing when the tenant service is off. */
export const TenantSwitcher: React.FC = () => (svc.tenantEnabled ? <Switcher /> : null);
