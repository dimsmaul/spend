import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ChevronsUpDown,
  CirclePlus,
  Globe,
  LogOut,
  Palette,
  Settings,
  User,
  Users,
  Zap,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n/useI18n";
import { CompanyNav, TenantSwitcher } from "@/features/tenant";
import { isActivePath, NAV_GROUPS } from "./nav-items";

/** The app's menu: the standard shadcn sidebar, a slide-in sheet on phones. */
export const AppSidebar: React.FC<{ onOpenTheme: () => void }> = ({ onOpenTheme }) => {
  const { pathname } = useLocation();
  const { user, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const { isMobile, setOpenMobile } = useSidebar();
  // Choosing a page closes the sheet on phones.
  const close = () => setOpenMobile(false);
  const name = user?.user_metadata?.name || user?.email?.split("@")[0] || t("nav.profile");

  return (
    // collapsing leaves a rail of icons; on phones it is still the slide-in sheet
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Spend" render={<Link to="/" onClick={close} />}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <Zap className="size-4 fill-current" />
              </span>
              <span className="font-semibold">Spend</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <TenantSwitcher />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip={t("nav.quickAdd")}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
                  render={<Link to="/transactions?action=add" onClick={close} />}
                >
                  <CirclePlus />
                  <span>{t("nav.quickAdd")}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{t(group.label)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ path, label, icon: Icon }) => {
                  const active = isActivePath(pathname, path);
                  return (
                    <SidebarMenuItem key={path}>
                      <SidebarMenuButton
                        tooltip={t(label)}
                        isActive={active}
                        render={<Link to={path} onClick={close} aria-current={active ? "page" : undefined} />}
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
        ))}
        <CompanyNav onNavigate={close} />
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<SidebarMenuButton size="lg" data-testid="user-dropdown-trigger" />}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted font-medium uppercase">
                  {name.charAt(0)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
                  <span className="truncate text-sm font-medium">{name}</span>
                  <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
                </span>
                <ChevronsUpDown className="ml-auto" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side={isMobile ? "top" : "right"} className="min-w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                    {user?.email}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  render={<Link to="/profile" onClick={close} className="flex w-full items-center gap-2" />}
                >
                  <User className="size-4" />
                  <span>{t("nav.profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link to="/members" onClick={close} className="flex w-full items-center gap-2" />}
                >
                  <Users className="size-4" />
                  <span>{t("nav.members")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  render={<Link to="/settings" onClick={close} className="flex w-full items-center gap-2" />}
                >
                  <Settings className="size-4" />
                  <span>{t("nav.settings")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="flex items-center justify-between"
                  onClick={() => setLocale(locale === "en" ? "id" : "en")}
                  data-testid="dropdown-language-toggle"
                >
                  <span className="flex items-center gap-2">
                    <Globe className="size-4" />
                    {locale === "en" ? "Bahasa Indonesia" : "English"}
                  </span>
                  <span className="font-mono text-xs uppercase text-muted-foreground">
                    {locale === "en" ? "ID" : "EN"}
                  </span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-2"
                  onClick={() => {
                    close();
                    onOpenTheme();
                  }}
                  data-testid="dropdown-theme"
                >
                  <Palette className="size-4" />
                  <span>{t("theme.menu")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="flex items-center gap-2 text-destructive focus:text-destructive"
                  onClick={() => signOut()}
                  data-testid="dropdown-logout"
                >
                  <LogOut className="size-4" />
                  <span>{t("auth.logout")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};
