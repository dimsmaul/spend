import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ContactFilters,
  ContactInput,
  DocFilters,
  DocInput,
  DocKind,
  JournalFilters,
  JournalInput,
  PaymentInput,
  Settings,
  WhtSide,
  WhtType,
} from "../types";
import * as api from "./api";

/** Every key starts with ["finance", tenantId], so one invalidation refreshes a company's finance data. */
export const financeKeys = {
  all: (t: string) => ["finance", t] as const,
  accounts: (t: string) => ["finance", t, "accounts"] as const,
  settings: (t: string) => ["finance", t, "settings"] as const,
  fiscalYears: (t: string) => ["finance", t, "fiscal-years"] as const,
  journals: (t: string, f: JournalFilters) => ["finance", t, "journals", f] as const,
  journal: (t: string, id: string) => ["finance", t, "journal", id] as const,
  report: (t: string, name: string, ...args: unknown[]) => ["finance", t, "report", name, ...args] as const,
  tax: (t: string, name: string, ...args: unknown[]) => ["finance", t, "tax", name, ...args] as const,
  contacts: (t: string, f: object, size: number) => ["finance", t, "contacts", f, size] as const,
  documents: (t: string, k: DocKind, f: DocFilters) => ["finance", t, "documents", k, f] as const,
  document: (t: string, k: DocKind, id: string) => ["finance", t, "document", k, id] as const,
};

export const JOURNAL_PAGE_SIZE = 20;
export const LIST_PAGE_SIZE = 20;
/** The service's largest page; pickers load this many contacts. */
export const PICKER_PAGE_SIZE = 200;

const on = (tenantId: string, enabled = true) => !!tenantId && enabled;

export const useAccounts = (t: string, enabled = true) =>
  useQuery({ queryKey: financeKeys.accounts(t), queryFn: () => api.listAccounts(t), enabled: on(t, enabled) });

export const useSettings = (t: string, enabled = true) =>
  useQuery({ queryKey: financeKeys.settings(t), queryFn: () => api.getSettings(t), enabled: on(t, enabled) });

export const useFiscalYears = (t: string, enabled = true) =>
  useQuery({ queryKey: financeKeys.fiscalYears(t), queryFn: () => api.listFiscalYears(t), enabled: on(t, enabled) });

export const useJournals = (t: string, f: JournalFilters) =>
  useQuery({
    queryKey: financeKeys.journals(t, f),
    queryFn: () => api.listJournals(t, f, JOURNAL_PAGE_SIZE),
    enabled: on(t),
  });

export const useJournal = (t: string, id: string | null) =>
  useQuery({ queryKey: financeKeys.journal(t, id ?? ""), queryFn: () => api.getJournal(t, id!), enabled: on(t, !!id) });

export const useTrialBalance = (t: string, from: string, to: string) =>
  useQuery({
    queryKey: financeKeys.report(t, "trial-balance", from, to),
    queryFn: () => api.trialBalance(t, from, to),
    enabled: on(t, !!from && !!to),
  });

export const useGeneralLedger = (t: string, accountId: string, from: string, to: string) =>
  useQuery({
    queryKey: financeKeys.report(t, "general-ledger", accountId, from, to),
    queryFn: () => api.generalLedger(t, accountId, from, to),
    enabled: on(t, !!accountId && !!from && !!to),
  });

export const useBalanceSheet = (t: string, asOf: string) =>
  useQuery({
    queryKey: financeKeys.report(t, "balance-sheet", asOf),
    queryFn: () => api.balanceSheet(t, asOf),
    enabled: on(t, !!asOf),
  });

export const useProfitLoss = (t: string, from: string, to: string, enabled = true) =>
  useQuery({
    queryKey: financeKeys.report(t, "profit-loss", from, to),
    queryFn: () => api.profitLoss(t, from, to),
    enabled: on(t, enabled && !!from && !!to),
  });

export const usePpn = (t: string, year: number, month: number) =>
  useQuery({
    queryKey: financeKeys.tax(t, "ppn", year, month),
    queryFn: () => api.ppnRecap(t, year, month),
    enabled: on(t),
  });

export const useWithholding = (t: string, year: number, month: number, type: WhtType, side: WhtSide) =>
  useQuery({
    queryKey: financeKeys.tax(t, "withholding", year, month, type, side),
    queryFn: () => api.whtRecap(t, year, month, type, side),
    enabled: on(t),
  });

/** A mutation that refreshes all of the company's finance data when it succeeds. */
function useFinanceMutation<V, R>(t: string, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: financeKeys.all(t) }),
  });
}

export const useSetup = (t: string) => useFinanceMutation(t, () => api.setup(t));
export const useUpdateSettings = (t: string) => useFinanceMutation(t, (b: Settings) => api.updateSettings(t, b));
export const useCreateAccount = (t: string) =>
  useFinanceMutation(t, (b: Parameters<typeof api.createAccount>[1]) => api.createAccount(t, b));
export const useUpdateAccount = (t: string) =>
  useFinanceMutation(t, (v: { id: string; body: Parameters<typeof api.updateAccount>[2] }) =>
    api.updateAccount(t, v.id, v.body),
  );
export const useDeleteAccount = (t: string) => useFinanceMutation(t, (id: string) => api.deleteAccount(t, id));

export const useCreateFiscalYear = (t: string) =>
  useFinanceMutation(t, (b: Parameters<typeof api.createFiscalYear>[1]) => api.createFiscalYear(t, b));
export const useUpdateFiscalYear = (t: string) =>
  useFinanceMutation(t, (v: { id: string; status: "OPEN" | "CLOSED" }) =>
    api.updateFiscalYear(t, v.id, { status: v.status }),
  );

export const useCreateJournal = (t: string) => useFinanceMutation(t, (b: JournalInput) => api.createJournal(t, b));
export const useUpdateJournal = (t: string) =>
  useFinanceMutation(t, (v: { id: string; body: JournalInput }) => api.updateJournal(t, v.id, v.body));
export const useDeleteJournal = (t: string) => useFinanceMutation(t, (id: string) => api.deleteJournal(t, id));
export const usePostJournal = (t: string) => useFinanceMutation(t, (id: string) => api.postJournal(t, id));
export const useVoidJournal = (t: string) =>
  useFinanceMutation(t, (v: { id: string; date: string }) => api.voidJournal(t, v.id, v.date));

export const useContacts = (t: string, f: ContactFilters, pageSize = LIST_PAGE_SIZE, enabled = true) =>
  useQuery({
    queryKey: financeKeys.contacts(t, f, pageSize),
    queryFn: () => api.listContacts(t, f, pageSize),
    enabled: on(t, enabled),
  });

export const useCreateContact = (t: string) => useFinanceMutation(t, (b: ContactInput) => api.createContact(t, b));
export const useUpdateContact = (t: string) =>
  useFinanceMutation(t, (v: { id: string; body: Partial<ContactInput> }) => api.updateContact(t, v.id, v.body));
export const useDeleteContact = (t: string) => useFinanceMutation(t, (id: string) => api.deleteContact(t, id));

export const useDocuments = (t: string, k: DocKind, f: DocFilters) =>
  useQuery({
    queryKey: financeKeys.documents(t, k, f),
    queryFn: () => api.listDocuments(t, k, f, LIST_PAGE_SIZE),
    enabled: on(t),
  });

export const useDocument = (t: string, k: DocKind, id: string | null) =>
  useQuery({
    queryKey: financeKeys.document(t, k, id ?? ""),
    queryFn: () => api.getDocument(t, k, id!),
    enabled: on(t, !!id),
  });

/** Withholding presets need finance.tax.read; callers pass `enabled` false without it. */
export const useWhtPresets = (t: string, enabled = true) =>
  useQuery({
    queryKey: financeKeys.tax(t, "presets"),
    queryFn: () => api.whtPresets(t),
    enabled: on(t, enabled),
    staleTime: Infinity,
  });

export const useCreateDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (b: DocInput) => api.createDocument(t, k, b));
export const useUpdateDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (v: { id: string; body: DocInput }) => api.updateDocument(t, k, v.id, v.body));
export const useDeleteDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (id: string) => api.deleteDocument(t, k, id));
export const usePostDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (id: string) => api.postDocument(t, k, id));
export const useVoidDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (v: { id: string; date: string }) => api.voidDocument(t, k, v.id, v.date));
export const useVoidPayment = (t: string, k: DocKind) =>
  useFinanceMutation(t, (v: { id: string; paymentId: string; date?: string }) =>
    api.voidPayment(t, k, v.id, v.paymentId, v.date),
  );
/** Returns the payment; the invalidation refetches the document. */
export const usePayDocument = (t: string, k: DocKind) =>
  useFinanceMutation(t, (v: { id: string; body: PaymentInput }) => api.payDocument(t, k, v.id, v.body));
