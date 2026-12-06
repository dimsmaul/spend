import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useI18n } from "@/i18n/useI18n";
import { COMPANY_NAV_ITEMS, isActivePath } from "@/components/layout/nav-items";
import * as svc from "@/lib/services";
import { useTenantAccess } from "../hooks/use-tenant-access";

const Group: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const { active, can } = useTenantAccess();

  const items = COMPANY_NAV_ITEMS.filter(
    (item) => (!item.permission || can(item.permission)) && (!item.needsFinance || svc.financeEnabled),
  );
  if (!active || items.length === 0) return null;

  return (
    <SidebarGroup data-testid="company-nav">
      <SidebarGroupLabel>{t("tenant.navGroup")}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(({ path, label, icon: Icon }) => {
            const current = isActivePath(pathname, path);
            return (
              <SidebarMenuItem key={path}>
                <SidebarMenuButton
                  tooltip={t(label)}
                  isActive={current}
                  render={<Link to={path} onClick={onNavigate} aria-current={current ? "page" : undefined} />}
                >
                  <Icon />
                  <span>{t(label)}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
};

/** The sidebar's "Company" group: only with the tenant service on and a company active. */
export const CompanyNav: React.FC<{ onNavigate?: () => void }> = (props) =>
  svc.tenantEnabled ? <Group {...props} /> : null;
