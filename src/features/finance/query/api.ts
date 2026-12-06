import * as svc from "@/lib/services";
import type {
  Account,
  AccountInput,
  BalanceSheet,
  Contact,
  ContactFilters,
  ContactInput,
  DocDetail,
  DocFilters,
  DocInput,
  DocKind,
  DocPayment,
  DocRow,
  PaymentInput,
  WhtPreset,
  FiscalYear,
  GeneralLedger,
  JournalDetail,
  JournalEntry,
  JournalFilters,
  JournalInput,
  List,
  PpnRecap,
  ProfitLoss,
  Settings,
  TrialBalance,
  WhtRecap,
  WhtSide,
  WhtType,
} from "../types";

/** Every finance call goes through here: base read per call (tests switch it), path scoped to the company. */
export const call = <T>(tenantId: string, path: string, init?: svc.ServiceInit) =>
  svc.serviceFetch<T>(svc.financeUrl, "finance", `/tenants/${encodeURIComponent(tenantId)}${path}`, init);

/** `?a=1&b=2` from the defined, non-empty values. */
export function qs(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}

const id = encodeURIComponent;

export const setup = (t: string) => call<Settings>(t, "/setup", { method: "POST" });
export const getSettings = (t: string) => call<Settings>(t, "/settings");
export const updateSettings = (t: string, body: Settings) => call<Settings>(t, "/settings", { method: "PATCH", body });

export const listAccounts = (t: string) => call<List<Account>>(t, "/accounts");
export const createAccount = (t: string, body: AccountInput) => call<Account>(t, "/accounts", { method: "POST", body });
export const updateAccount = (t: string, accountId: string, body: Partial<AccountInput>) =>
  call<Account>(t, `/accounts/${id(accountId)}`, { method: "PATCH", body });
export const deleteAccount = (t: string, accountId: string) =>
  call<{ ok: true }>(t, `/accounts/${id(accountId)}`, { method: "DELETE" });

export const listFiscalYears = (t: string) => call<List<FiscalYear>>(t, "/fiscal-years");
export const createFiscalYear = (t: string, body: { name: string; start_date: string; end_date: string }) =>
  call<FiscalYear>(t, "/fiscal-years", { method: "POST", body });
export const updateFiscalYear = (t: string, fyId: string, body: { name?: string; status?: "OPEN" | "CLOSED" }) =>
  call<FiscalYear>(t, `/fiscal-years/${id(fyId)}`, { method: "PATCH", body });

export const listJournals = (t: string, f: JournalFilters, pageSize: number) =>
  call<List<JournalEntry>>(t, `/journals${qs({ ...f, page_size: pageSize })}`);
export const getJournal = (t: string, jId: string) => call<JournalDetail>(t, `/journals/${id(jId)}`);
export const createJournal = (t: string, body: JournalInput) =>
  call<JournalDetail>(t, "/journals", { method: "POST", body });
export const updateJournal = (t: string, jId: string, body: JournalInput) =>
  call<JournalDetail>(t, `/journals/${id(jId)}`, { method: "PATCH", body });
export const deleteJournal = (t: string, jId: string) =>
  call<{ ok: true }>(t, `/journals/${id(jId)}`, { method: "DELETE" });
export const postJournal = (t: string, jId: string) =>
  call<JournalDetail>(t, `/journals/${id(jId)}/post`, { method: "POST" });
export const voidJournal = (t: string, jId: string, date: string) =>
  call<{ id: string; status: "VOID"; reversal_id: string }>(t, `/journals/${id(jId)}/void`, {
    method: "POST",
    body: { date },
  });

export const trialBalance = (t: string, from: string, to: string) =>
  call<TrialBalance>(t, `/reports/trial-balance${qs({ from, to })}`);
export const generalLedger = (t: string, account_id: string, from: string, to: string) =>
  call<GeneralLedger>(t, `/reports/general-ledger${qs({ account_id, from, to })}`);
export const balanceSheet = (t: string, as_of: string) =>
  call<BalanceSheet>(t, `/reports/balance-sheet${qs({ as_of })}`);
export const profitLoss = (t: string, from: string, to: string) =>
  call<ProfitLoss>(t, `/reports/profit-loss${qs({ from, to })}`);

export const ppnRecap = (t: string, year: number, month: number) =>
  call<PpnRecap>(t, `/tax/ppn${qs({ year, month })}`);
export const whtRecap = (t: string, year: number, month: number, type: WhtType, side: WhtSide) =>
  call<WhtRecap>(t, `/tax/withholding${qs({ year, month, type, side })}`);
export const listContacts = (t: string, f: ContactFilters, pageSize: number) =>
  call<List<Contact>>(t, `/contacts${qs({ ...f, page_size: pageSize })}`);
export const createContact = (t: string, body: ContactInput) => call<Contact>(t, "/contacts", { method: "POST", body });
export const updateContact = (t: string, contactId: string, body: Partial<ContactInput>) =>
  call<Contact>(t, `/contacts/${id(contactId)}`, { method: "PATCH", body });
export const deleteContact = (t: string, contactId: string) =>
  call<{ ok: true }>(t, `/contacts/${id(contactId)}`, { method: "DELETE" });

export const listDocuments = (t: string, kind: DocKind, f: DocFilters, pageSize: number) =>
  call<List<DocRow>>(t, `/${kind}${qs({ ...f, page_size: pageSize })}`);
export const getDocument = (t: string, kind: DocKind, docId: string) =>
  call<DocDetail>(t, `/${kind}/${id(docId)}`);
export const createDocument = (t: string, kind: DocKind, body: DocInput) =>
  call<DocDetail>(t, `/${kind}`, { method: "POST", body });
export const updateDocument = (t: string, kind: DocKind, docId: string, body: DocInput) =>
  call<DocDetail>(t, `/${kind}/${id(docId)}`, { method: "PATCH", body });
export const deleteDocument = (t: string, kind: DocKind, docId: string) =>
  call<{ ok: true }>(t, `/${kind}/${id(docId)}`, { method: "DELETE" });
export const postDocument = (t: string, kind: DocKind, docId: string) =>
  call<DocDetail>(t, `/${kind}/${id(docId)}/post`, { method: "POST" });
export const voidDocument = (t: string, kind: DocKind, docId: string, date: string) =>
  call<DocDetail>(t, `/${kind}/${id(docId)}/void`, { method: "POST", body: { date } });
export const payDocument = (t: string, kind: DocKind, docId: string, body: PaymentInput) =>
  call<DocPayment>(t, `/${kind}/${id(docId)}/payments`, { method: "POST", body });
export const voidPayment = (t: string, kind: DocKind, docId: string, paymentId: string, date?: string) =>
  call<DocDetail>(t, `/${kind}/${id(docId)}/payments/${id(paymentId)}/void`, { method: "POST", body: { date } });
export const whtPresets = (t: string) => call<List<WhtPreset>>(t, "/tax/presets");

/** The CSV text of an export. */
export const exportCsv = (t: string, kind: "efaktur" | "bupot", year: number, month: number, type?: WhtType) =>
  call<string>(t, `/tax/export/${kind}.csv${qs({ year, month, type })}`);
