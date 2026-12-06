import {
  BarChart3,
  Bot,
  BookOpen,
  Building2,
  CalendarDays,
  FileBarChart,
  FileText,
  Handshake,
  Inbox,
  Landmark,
  LayoutDashboard,
  NotebookText,
  Percent,
  PiggyBank,
  Receipt,
  ReceiptText,
  Repeat,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

/** The sidebar's pages. Members and profile live in the account menu at its foot. */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "nav.groupMain",
    items: [
      { path: "/", label: "nav.dashboard", icon: LayoutDashboard },
      { path: "/transactions", label: "nav.transactions", icon: Receipt },
      { path: "/budget", label: "nav.budget", icon: PiggyBank },
      { path: "/calendar", label: "nav.calendar", icon: CalendarDays },
      { path: "/inbox", label: "nav.inbox", icon: Inbox },
    ],
  },
  {
    label: "nav.groupMoney",
    items: [
      { path: "/wallets", label: "nav.wallets", icon: Wallet },
      { path: "/debts", label: "nav.debts", icon: Handshake },
      { path: "/goals", label: "nav.goals", icon: Target },
      { path: "/recurring", label: "nav.recurring", icon: Repeat },
    ],
  },
  {
    label: "nav.groupInsight",
    items: [
      { path: "/reports", label: "nav.reports", icon: BarChart3 },
      { path: "/advisor", label: "nav.advisor", icon: Bot },
    ],
  },
];

export interface CompanyNavItem extends NavItem {
  /** Hidden unless the user has this permission in the active company. */
  permission?: string;
  /** Hidden unless the finance service is configured. */
  needsFinance?: boolean;
}

/** The "Company" group, shown only with the tenant service on and a company active. */
export const COMPANY_NAV_ITEMS: CompanyNavItem[] = [
  { path: "/tenant/settings", label: "tenant.navSettings", icon: Building2 },
  // finance (pages live in features/finance)
  { path: "/finance", label: "finance.nav.overview", icon: Landmark, permission: "finance.accounts.read", needsFinance: true },
  { path: "/finance/accounts", label: "finance.nav.accounts", icon: BookOpen, permission: "finance.accounts.read", needsFinance: true },
  { path: "/finance/contacts", label: "finance.nav.contacts", icon: Users, permission: "finance.contacts.read", needsFinance: true },
  { path: "/finance/invoices", label: "finance.nav.invoices", icon: FileText, permission: "finance.invoices.read", needsFinance: true },
  { path: "/finance/bills", label: "finance.nav.bills", icon: ReceiptText, permission: "finance.bills.read", needsFinance: true },
  { path: "/finance/journals", label: "finance.nav.journals", icon: NotebookText, permission: "finance.journals.read", needsFinance: true },
  { path: "/finance/reports", label: "finance.nav.reports", icon: FileBarChart, permission: "finance.reports.read", needsFinance: true },
  { path: "/finance/tax", label: "finance.nav.tax", icon: Percent, permission: "finance.tax.read", needsFinance: true },
];

/** A page is also current on its detail routes, such as /budget/123. */
export const isActivePath = (pathname: string, path: string) =>
  path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);

/** The title shown in the top bar; null for routes outside the menu. */
export function pageLabel(pathname: string): string | null {
  const extra: NavItem[] = [
    { path: "/members", label: "nav.members", icon: Wallet },
    { path: "/profile", label: "nav.profile", icon: Wallet },
    { path: "/settings", label: "nav.settings", icon: Wallet },
    // reachable from the finance overview, not from the sidebar
    { path: "/finance/fiscal-years", label: "finance.nav.fiscalYears", icon: Wallet },
  ];
  // the longest matching path wins: /finance/accounts is not "Finance overview"
  const matches = [...NAV_GROUPS.flatMap((group) => group.items), ...COMPANY_NAV_ITEMS, ...extra].filter((item) =>
    isActivePath(pathname, item.path),
  );
  return matches.sort((a, b) => b.path.length - a.path.length)[0]?.label ?? null;
}
