import type { TranslationDictionary } from "../types";
import { en as auth } from "@/features/auth/i18n/i18n";
import { en as members } from "@/features/members/i18n/i18n";
import { en as profile } from "@/features/profile/i18n/i18n";
import { en as transactions } from "@/features/transactions/i18n/i18n";
import { en as calendar } from "@/features/calendar/i18n/i18n";
import { en as dashboard } from "@/features/dashboard/i18n/i18n";
import { en as reports } from "@/features/reports/i18n/i18n";
import { en as advisor } from "@/features/advisor/i18n/i18n";
import { en as aiSettings } from "@/features/ai/i18n/i18n";
import { en as budgets } from "@/features/budgets/i18n/i18n";
import { en as cutoff } from "@/features/cutoff/i18n/i18n";
import { en as categoryRules } from "@/features/categories/i18n/i18n";
import { en as theme } from "@/features/theme/i18n/i18n";
import { en as wallets } from "@/features/wallets/i18n/i18n";
import { en as inbox } from "@/features/inbox/i18n/i18n";
import { en as recurring } from "@/features/recurring/i18n/i18n";
import { en as goals } from "@/features/goals/i18n/i18n";
import { en as debts } from "@/features/debts/i18n/i18n";

export const en: TranslationDictionary = {
  nav: {
    dashboard: "Dashboard",
    budget: "Budget",
    transactions: "Transactions",
    calendar: "Calendar",
    inbox: "Inbox",
    wallets: "Wallets",
    debts: "Debts",
    goals: "Goals",
    recurring: "Recurring",
    reports: "Reports",
    advisor: "Advisor",
    members: "Members",
    profile: "Profile",
    settings: "Settings",
    quickAdd: "New Transaction",
    groupMain: "Daily",
    groupMoney: "Money",
    groupInsight: "Insights",
  },
  common: {
    theme: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    themeSystem: "System",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    edit: "Edit",
    add: "Add",
    approve: "Approve",
    pause: "Pause",
    resume: "Resume",
    close: "Close",
    confirm: "Confirm",
    back: "Back",
    loading: "Loading...",
    actions: "Actions",
    filter: "Filter",
    search: "Search",
    language: "Language",
    english: "English",
    indonesian: "Indonesian",
    switchLanguage: "Switch Language",
    saving: "Saving...",
    deleting: "Deleting...",
    create: "Create",
    update: "Update",
    apply: "Apply",
    reset: "Reset",
    retry: "Retry",
    next: "Next",
    previous: "Previous",
    yes: "Yes",
    no: "No",
    all: "All",
    none: "None",
    optional: "Optional",
    required: "Required",
    error: "Error",
    success: "Success",
    active: "Active",
    inactive: "Inactive",
    paused: "Paused",
    name: "Name",
    description: "Description",
    amount: "Amount",
    date: "Date",
    category: "Category",
    wallet: "Wallet",
    type: "Type",
    income: "Income",
    expense: "Expense",
    total: "Total",
    status: "Status",
    note: "Note",
    selectDate: "Select date",
    selectWallet: "Select wallet",
    noData: "No data yet",
    somethingWrong: "Something went wrong. Please try again.",
    loadFailed: "Failed to load data. Please try again.",
  },
  calculator: {
    title: "Quick Calculator",
    useAmount: "Use This Amount",
  },
  ...auth,
  ...members,
  ...profile,
  ...transactions,
  ...calendar,
  ...dashboard,
  ...reports,
  ...advisor,
  ...aiSettings,
  ...budgets,
  ...cutoff,
  ...categoryRules,
  ...theme,
  ...wallets,
  ...inbox,
  ...recurring,
  ...goals,
  ...debts,
};
