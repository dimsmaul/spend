import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  PiggyBank,
  Receipt,
  CalendarDays,
  Inbox,
  Wallet,
  Handshake,
  Target,
  Repeat,
  BarChart3,
  Bot,
  User,
  Users,
  Menu,
  X,
  LogIn,
  LogOut,
  Globe,
  Palette,
  Camera,
} from "lucide-react";
import { ThemeDialog, useBackgroundSync } from "@/features/theme";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n/useI18n";
import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const [themeOpen, setThemeOpen] = useState(false);
  useBackgroundSync(!!user);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    { label: t("nav.dashboard"), path: "/", icon: LayoutDashboard },
    { label: t("nav.budget"), path: "/budget", icon: PiggyBank },
    { label: t("nav.transactions"), path: "/transactions", icon: Receipt },
    { label: t("nav.calendar"), path: "/calendar", icon: CalendarDays },
    { label: t("nav.inbox"), path: "/inbox", icon: Inbox },
    { label: t("nav.wallets"), path: "/wallets", icon: Wallet },
    { label: t("nav.debts"), path: "/debts", icon: Handshake },
    { label: t("nav.goals"), path: "/goals", icon: Target },
    { label: t("nav.recurring"), path: "/recurring", icon: Repeat },
    { label: t("nav.reports"), path: "/reports", icon: BarChart3 },
    { label: t("nav.advisor"), path: "/advisor", icon: Bot },
    { label: t("nav.members"), path: "/members", icon: Users },
    { label: t("nav.profile"), path: "/profile", icon: User },
  ];

  const activeNavItem = user
    ? navItems.find((item) =>
        item.path === "/" ? location.pathname === "/" : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
      )
    : undefined;

  return (
    <div className="min-h-dvh text-foreground flex flex-col">
      {/* Standard Shadcn Navbar */}
      <header className="sticky top-0 z-50 w-full bg-white/15 dark:bg-black/10 backdrop-blur-2xl pt-[env(safe-area-inset-top,0px)] lg:border-b">
        <div className="container mx-auto flex h-14 items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-6">
            <Link to={user ? "/" : "/login"} className="flex items-center gap-2 font-bold tracking-tight text-base">
              {/* phone: the name of the page you are on (the app name is just noise there) */}
              <span className={activeNavItem ? "hidden lg:inline" : ""}>Spend</span>
              {activeNavItem && (
                <span data-testid="mobile-page-title" className="lg:hidden">
                  {activeNavItem.label}
                </span>
              )}
            </Link>

            {user && (
              <nav className="hidden lg:flex items-center gap-1 text-sm">
                {navItems
                  .filter((item) => item.path !== "/members" && item.path !== "/profile")
                  .map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                          isActive
                            ? "bg-white/45 text-foreground ring-1 ring-white/60 shadow-sm backdrop-blur dark:bg-white/15 dark:ring-white/15"
                            : "text-muted-foreground hover:bg-white/30 hover:text-foreground dark:hover:bg-white/10"
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs"
                      data-testid="user-dropdown-trigger"
                    />
                  }
                >
                  <User className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {user.email?.split("@")[0] || user.user_metadata?.name || t("nav.profile")}
                  </span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-xs font-medium leading-none text-foreground">
                          {user.user_metadata?.name || user.email?.split("@")[0] || "User"}
                        </p>
                        <p className="text-xs leading-none text-muted-foreground truncate">
                          {user.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem render={<Link to="/profile" className="flex items-center gap-2 w-full cursor-pointer" />}>
                    <User className="h-4 w-4" />
                    <span>{t("nav.profile")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link to="/members" className="flex items-center gap-2 w-full cursor-pointer" />}>
                    <Users className="h-4 w-4" />
                    <span>{t("nav.members")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="flex items-center justify-between cursor-pointer"
                    onClick={() => setLocale(locale === "en" ? "id" : "en")}
                    data-testid="dropdown-language-toggle"
                  >
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4" />
                      <span>{locale === "en" ? "Bahasa Indonesia" : "English"}</span>
                    </div>
                    <span className="text-xs text-muted-foreground font-mono uppercase">
                      {locale === "en" ? "ID" : "EN"}
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="flex items-center gap-2 cursor-pointer"
                    onClick={() => setThemeOpen(true)}
                    data-testid="dropdown-theme"
                  >
                    <Palette className="h-4 w-4" />
                    <span>{t("theme.menu")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="flex items-center gap-2 cursor-pointer text-destructive focus:text-destructive"
                    onClick={() => signOut()}
                    data-testid="dropdown-logout"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t("auth.logout")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : location.pathname !== "/login" ? (
              <Link to="/login">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  <LogIn className="h-4 w-4" />
                  <span>{t("auth.login")}</span>
                </Button>
              </Link>
            ) : null}

            {user && (
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden h-8 w-8"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              >
                {isMobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      {user && isMobileMenuOpen && (
        <>
        {/* tap anywhere outside the menu to close it */}
        <button
          type="button"
          aria-label={t("common.cancel")}
          className="lg:hidden fixed inset-0 z-40 cursor-default bg-black/10"
          onClick={() => setIsMobileMenuOpen(false)}
        />
        {/* a floating dropdown over the page: it does not push the content down */}
        <div
          data-testid="mobile-menu"
          className="lg:hidden fixed inset-x-4 top-[calc(env(safe-area-inset-top,0px)+3.75rem)] z-50 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-3xl border border-white/30 bg-popover p-3 shadow-xl backdrop-blur-2xl animate-in fade-in-0 slide-in-from-top-2 duration-200 dark:border-white/10"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {navItems
              .filter((item) => item.path !== "/calendar")
              .map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-full text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-white/45 text-foreground ring-1 ring-white/60 shadow-sm dark:bg-white/15 dark:ring-white/15"
                        : "text-muted-foreground hover:bg-white/30 hover:text-foreground dark:hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
          </div>
        </div>
        </>
      )}

      {/* Main Content Area */}
      <main
        className={`container mx-auto flex-1 px-4 sm:px-8 py-6 ${
          user ? "pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:pb-6" : "pb-6"
        } space-y-6`}
      >
        <PwaInstallBanner />
        {/* every page change fades and slides in; the key remounts the wrapper per route */}
        <div
          key={location.pathname}
          className="space-y-6 animate-in fade-in-0 slide-in-from-bottom-3 duration-300 motion-reduce:animate-none"
        >
          {children}
        </div>
      </main>

      {user && themeOpen && <ThemeDialog open onOpenChange={setThemeOpen} />}

      {/* Mobile Bottom Navigation Bar (Standard Shadcn tokens) */}
      {user && (
        <nav className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pointer-events-none">
          {/* floating pill, like a native tab bar */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/50 bg-card px-2 py-2 shadow-lg backdrop-blur-2xl dark:border-white/10">
            {[
              { label: t("nav.dashboard"), path: "/", icon: LayoutDashboard },
              { label: t("nav.budget"), path: "/budget", icon: PiggyBank },
              { label: t("nav.transactions"), path: "/transactions", icon: Receipt },
              { label: t("nav.inbox"), path: "/inbox", icon: Inbox },
            ].map((item, index) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <React.Fragment key={item.path}>
                {/* receipt scan lives in the middle of the tab bar (it opens the scan dialog on Transactions) */}
                {index === 2 && (
                  <button
                    type="button"
                    data-testid="bottom-scan"
                    aria-label={t("transactions.scanReceipt")}
                    onClick={() => navigate("/transactions", { state: { openScan: Date.now() } })}
                    className="mx-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform duration-200 active:scale-90"
                  >
                    <Camera className="h-5 w-5" />
                  </button>
                )}
                <Link
                  to={item.path}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-2.5 text-xs font-medium transition-all duration-200 active:scale-90 ${
                    isActive
                      ? "bg-white/45 text-foreground ring-1 ring-white/60 shadow-sm dark:bg-white/15 dark:ring-white/15"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {/* only the active tab shows its name, so the pill stays compact on small phones */}
                  <span className={isActive ? "" : "sr-only"}>{item.label}</span>
                </Link>
                </React.Fragment>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};
