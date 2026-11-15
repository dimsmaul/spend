import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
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
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import { useThemeStore, type ThemeMode } from "@/stores/themeStore";

const NEXT_THEME: Record<ThemeMode, ThemeMode> = { light: "dark", dark: "system", system: "light" };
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
  const { user, signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const themeMode = useThemeStore((s) => s.mode);
  const setThemeMode = useThemeStore((s) => s.setMode);
  const ThemeIcon = themeMode === "light" ? Sun : themeMode === "dark" ? Moon : Monitor;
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

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Standard Shadcn Navbar */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-14 items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-6">
            <Link to={user ? "/" : "/login"} className="flex items-center gap-2 font-bold tracking-tight text-base">
              <span>Spend</span>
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
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          isActive
                            ? "bg-secondary text-secondary-foreground"
                            : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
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
                    className="flex items-center justify-between cursor-pointer"
                    onClick={() => setThemeMode(NEXT_THEME[themeMode])}
                    data-testid="dropdown-theme-toggle"
                  >
                    <div className="flex items-center gap-2">
                      <ThemeIcon className="h-4 w-4" />
                      <span>{t("common.theme")}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {t(themeMode === "light" ? "common.themeLight" : themeMode === "dark" ? "common.themeDark" : "common.themeSystem")}
                    </span>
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
        <div className="lg:hidden border-b bg-background px-4 py-3">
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
                    className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main
        className={`container mx-auto flex-1 px-4 sm:px-8 py-6 ${
          user ? "pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-6" : "pb-6"
        } space-y-6`}
      >
        <PwaInstallBanner />
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar (Standard Shadcn tokens) */}
      {user && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="flex items-center justify-around">
            {[
              { label: t("nav.dashboard"), path: "/", icon: LayoutDashboard },
              { label: t("nav.budget"), path: "/budget", icon: PiggyBank },
              { label: t("nav.transactions"), path: "/transactions", icon: Receipt },
              { label: t("nav.inbox"), path: "/inbox", icon: Inbox },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center gap-1 px-3 py-1 rounded-md text-[10px] font-medium transition-colors ${
                    isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
};
