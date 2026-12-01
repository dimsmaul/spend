import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogIn } from "lucide-react";
import { ThemeDialog } from "@/features/theme";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n/useI18n";
import { AppSidebar } from "./AppSidebar";
import { HEADER_ACTIONS_ID } from "./header-actions";
import { pageLabel } from "./nav-items";

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const location = useLocation();
  const { user } = useAuth();
  const { t } = useI18n();
  const [themeOpen, setThemeOpen] = useState(false);
  const title = pageLabel(location.pathname);

  // every page change fades and slides in; the key remounts the wrapper per route.
  // The sidebar's quick add also remounts when already on the page, so its form opens again.
  const pageKey = location.search.includes("action=add") ? location.key : location.pathname;
  const page = (
    <div
      key={pageKey}
      className="space-y-6 animate-in fade-in-0 slide-in-from-bottom-3 duration-300 motion-reduce:animate-none"
    >
      {children}
    </div>
  );

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col text-foreground">
        <header className="flex h-14 items-center justify-between border-b px-4 sm:px-8">
          <Link to="/login" className="font-bold tracking-tight">
            Spend
          </Link>
          {location.pathname !== "/login" && (
            <Link to="/login">
              <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                <LogIn className="size-4" />
                <span>{t("auth.login")}</span>
              </Button>
            </Link>
          )}
        </header>
        <main className="container mx-auto flex-1 px-4 py-6 sm:px-8">{page}</main>
      </div>
    );
  }

  return (
    // sizes and structure follow shadcn's dashboard-01 block
    <TooltipProvider>
      <SidebarProvider
        // the sidebar writes this cookie; reading it back keeps it minimized after a reload
        defaultOpen={!document.cookie.includes("sidebar_state=false")}
        // the content card is as tall as the screen; only what is inside it scrolls
        className="h-svh overflow-hidden"
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 72)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar onOpenTheme={() => setThemeOpen(true)} />
        {/* min-w-0: wide tables scroll inside the page instead of stretching it */}
        <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
          <header className="flex h-(--header-height) shrink-0 items-center gap-1 border-b px-4 lg:gap-2 lg:px-6">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
            <span data-testid="page-title" className="truncate text-base font-medium">
              {title ? t(title) : "Spend"}
            </span>
            {/* a page's own buttons go here, see HeaderActions */}
            <div id={HEADER_ACTIONS_ID} className="ml-auto flex shrink-0 items-center gap-2" />
          </header>
          {/* keyed like the page, so a new page starts at the top */}
          <div
            key={pageKey}
            data-testid="page-scroll"
            className="@container/main min-h-0 flex-1 overflow-y-auto px-4 py-4 md:py-6 lg:px-6"
          >
            {page}
          </div>
        </SidebarInset>
        {themeOpen && <ThemeDialog open onOpenChange={setThemeOpen} />}
      </SidebarProvider>
    </TooltipProvider>
  );
};
