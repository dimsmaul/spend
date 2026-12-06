import {
  BookOpen,
  CalendarRange,
  FileBarChart,
  FileText,
  NotebookText,
  Percent,
  ReceiptText,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface FinanceLink {
  path: string;
  /** i18n keys */
  label: string;
  description: string;
  icon: LucideIcon;
  /** Shown on the overview only with this permission. */
  permission: string;
}

/**
 * The overview's quick links. EXTENSION POINT: contacts, invoices and bills append their entry here
 * (their sidebar items go to COMPANY_NAV_ITEMS in components/layout/nav-items.ts).
 */
export const FINANCE_LINKS: FinanceLink[] = [
  { path: "/finance/accounts", label: "finance.nav.accounts", description: "finance.links.accounts", icon: BookOpen, permission: "finance.accounts.read" },
  { path: "/finance/fiscal-years", label: "finance.nav.fiscalYears", description: "finance.links.fiscalYears", icon: CalendarRange, permission: "finance.journals.read" },
  { path: "/finance/contacts", label: "finance.nav.contacts", description: "finance.links.contacts", icon: Users, permission: "finance.contacts.read" },
  { path: "/finance/invoices", label: "finance.nav.invoices", description: "finance.links.invoices", icon: FileText, permission: "finance.invoices.read" },
  { path: "/finance/bills", label: "finance.nav.bills", description: "finance.links.bills", icon: ReceiptText, permission: "finance.bills.read" },
  { path: "/finance/journals", label: "finance.nav.journals", description: "finance.links.journals", icon: NotebookText, permission: "finance.journals.read" },
  { path: "/finance/reports", label: "finance.nav.reports", description: "finance.links.reports", icon: FileBarChart, permission: "finance.reports.read" },
  { path: "/finance/tax", label: "finance.nav.tax", description: "finance.links.tax", icon: Percent, permission: "finance.tax.read" },
];
