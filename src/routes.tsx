import { Navigate, useLocation, type RouteObject } from "react-router-dom";
import { DashboardPage } from "@/features/dashboard";
import { BudgetPage, BudgetDetailPage } from "@/features/budgets";
import { TransactionsPage } from "@/features/transactions";
import { InboxPage } from "@/features/inbox";
import { WalletsPage, WalletDetailPage } from "@/features/wallets";
import { DebtsPage } from "@/features/debts";
import { GoalsPage } from "@/features/goals";
import { RecurringPage } from "@/features/recurring";
import { ReportsPage } from "@/features/reports";
import { AdvisorPage } from "@/features/advisor";
import { ProfilePage, SettingsPage } from "@/features/profile";
import { MembersPage } from "@/features/members";
import { TenantSettingsPage } from "@/features/tenant";
import {
  AccountsPage,
  BillsPage,
  ContactsPage,
  FinanceOverviewPage,
  InvoicesPage,
  FinanceReportsPage,
  FiscalYearsPage,
  JournalsPage,
  TaxPage,
} from "@/features/finance";
import { CalendarPage } from "@/features/calendar";
import { AuthPage, SetupPage, AuthCallbackPage, ProtectedRoute } from "@/features/auth";

function RegisterRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to={{ pathname: "/login", search: location.search }}
      replace
      state={location.state}
    />
  );
}

const publicRoutes: RouteObject[] = [
  { path: "/login", element: <AuthPage /> },
  { path: "/reset-password", element: <AuthPage mode="reset" /> },
  { path: "/forgot-password", element: <AuthPage mode="forgot" /> },
  { path: "/register", element: <RegisterRedirect /> },
  { path: "/signup", element: <RegisterRedirect /> },
  { path: "/setup", element: <SetupPage /> },
  { path: "/auth/callback", element: <AuthCallbackPage /> },
  { path: "/auth/confirm", element: <AuthCallbackPage /> },
];

const protectedRoutes: RouteObject[] = [
  { path: "/", element: <DashboardPage /> },
  { path: "/budget", element: <BudgetPage /> },
  { path: "/budget/:id", element: <BudgetDetailPage /> },
  { path: "/transactions", element: <TransactionsPage /> },
  { path: "/calendar", element: <CalendarPage /> },
  { path: "/inbox", element: <InboxPage /> },
  { path: "/wallets", element: <WalletsPage /> },
  { path: "/wallets/:id", element: <WalletDetailPage /> },
  { path: "/debts", element: <DebtsPage /> },
  { path: "/goals", element: <GoalsPage /> },
  { path: "/recurring", element: <RecurringPage /> },
  { path: "/reports", element: <ReportsPage /> },
  { path: "/advisor", element: <AdvisorPage /> },
  { path: "/members", element: <MembersPage /> },
  { path: "/users", element: <MembersPage /> },
  { path: "/tenant/settings", element: <TenantSettingsPage /> },
  { path: "/finance/contacts", element: <ContactsPage /> },
  { path: "/finance/invoices", element: <InvoicesPage /> },
  { path: "/finance/bills", element: <BillsPage /> },
  { path: "/finance", element: <FinanceOverviewPage /> },
  { path: "/finance/accounts", element: <AccountsPage /> },
  { path: "/finance/fiscal-years", element: <FiscalYearsPage /> },
  { path: "/finance/journals", element: <JournalsPage /> },
  { path: "/finance/reports", element: <FinanceReportsPage /> },
  { path: "/finance/tax", element: <TaxPage /> },
  { path: "/profile", element: <ProfilePage /> },
  { path: "/settings", element: <SettingsPage /> },
];

export const routes: RouteObject[] = [
  ...publicRoutes,
  { element: <ProtectedRoute />, children: protectedRoutes },
  { path: "*", element: <Navigate to="/" replace /> },
];
