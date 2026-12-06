import React, { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListPagination } from "@/components/list-pagination";
import { useI18n } from "@/i18n/useI18n";
import { DocStatusBadge } from "../components/doc-status-badge";
import { DocumentDetailDialog } from "../components/document-detail";
import { DocumentFormDialog } from "../components/document-form";
import { ErrorAlert, LabeledInput, LabeledSelect } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { num } from "../components/helpers";
import { outstanding } from "../document-math";
import { useFinance, useMoney } from "../hooks/use-finance";
import { LIST_PAGE_SIZE, PICKER_PAGE_SIZE, useAccounts, useContacts, useDocuments } from "../query/queries";
import { DOC_STATUSES, type DocDetail, type DocKind } from "../types";

const ALL = "all";

const Documents: React.FC<{ kind: DocKind }> = ({ kind }) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const { tenantId, can } = useFinance();
  const bill = kind === "bills";
  const canManage = can(`finance.${kind}.manage`);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState(ALL);
  const [contact, setContact] = useState(ALL);
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{ doc: DocDetail | null } | null>(null);

  const docs = useDocuments(tenantId, kind, {
    from,
    to,
    status: status === ALL ? undefined : status,
    contact_id: contact === ALL ? undefined : contact,
    page,
  });
  // the line editor, the payment's cash accounts and the account names need the accounts list
  const accounts = useAccounts(tenantId, can("finance.accounts.read"));
  const contacts = useContacts(tenantId, { kind: bill ? "VENDOR" : "CUSTOMER" }, PICKER_PAGE_SIZE, can("finance.contacts.read"));
  const items = docs.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((docs.data?.total ?? 0) / LIST_PAGE_SIZE));

  // any filter change goes back to page 1
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <LabeledInput id="filter-from" type="date" label={t("finance.filters.from")} value={from} onChange={(e) => filter(setFrom)(e.target.value)} className="w-40" />
        <LabeledInput id="filter-to" type="date" label={t("finance.filters.to")} value={to} onChange={(e) => filter(setTo)(e.target.value)} className="w-40" />
        <LabeledSelect
          label={t("finance.documents.status")}
          value={status}
          onChange={filter(setStatus)}
          className="w-36"
          options={[{ value: ALL, label: t("common.all") }, ...DOC_STATUSES.map((s) => ({ value: s, label: t(`finance.documents.status_${s}`) }))]}
        />
        {contacts.data && (
          <LabeledSelect
            label={t(bill ? "finance.bills.contact" : "finance.invoices.contact")}
            value={contact}
            onChange={filter(setContact)}
            className="w-48"
            options={[{ value: ALL, label: t("common.all") }, ...contacts.data.items.map((c) => ({ value: c.id, label: c.name }))]}
          />
        )}
        {canManage && can("finance.accounts.read") && (
          <Button size="sm" className="ml-auto gap-1.5" onClick={() => setForm({ doc: null })} disabled={!accounts.data}>
            <Plus className="h-4 w-4" />
            {t(`finance.${kind}.add`)}
          </Button>
        )}
      </div>
      {canManage && !can("finance.accounts.read") && (
        <p data-testid="needs-accounts" className="text-xs text-muted-foreground">
          {t("finance.documents.needsAccounts")}
        </p>
      )}

      <ErrorAlert error={docs.error} />
      {docs.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t(`finance.${kind}.empty`)}</p>}
      {items.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.documents.number")}</TableHead>
                  <TableHead>{t(bill ? "finance.bills.contact" : "finance.invoices.contact")}</TableHead>
                  <TableHead>{t("finance.documents.date")}</TableHead>
                  <TableHead>{t("finance.documents.dueDate")}</TableHead>
                  <TableHead className={num}>{t("finance.total")}</TableHead>
                  <TableHead className={num}>{t("finance.documents.outstanding")}</TableHead>
                  <TableHead>{t("finance.documents.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((d) => (
                  <TableRow key={d.id} data-testid={`doc-${d.id}`}>
                    <TableCell>
                      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setDetailId(d.id)}>
                        {d.number ?? t("finance.documents.draft")}
                      </Button>
                    </TableCell>
                    <TableCell>{d.contact?.name}</TableCell>
                    <TableCell>{formatDate(d.date)}</TableCell>
                    <TableCell>{formatDate(d.due_date)}</TableCell>
                    <TableCell className={num}>{money(d.total)}</TableCell>
                    <TableCell className={num}>{d.status === "DRAFT" || d.status === "VOID" ? "" : money(outstanding(d))}</TableCell>
                    <TableCell>
                      <DocStatusBadge status={d.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <ListPagination page={page} pageCount={pageCount} onPageChange={setPage} />

      <DocumentDetailDialog
        tenantId={tenantId}
        kind={kind}
        id={detailId}
        accounts={accounts.data?.items ?? []}
        onClose={() => setDetailId(null)}
        onEdit={(doc) => {
          setDetailId(null);
          setForm({ doc });
        }}
      />
      <DocumentFormDialog
        tenantId={tenantId}
        kind={kind}
        accounts={accounts.data?.items ?? []}
        document={form?.doc ?? null}
        open={!!form}
        onOpenChange={(open) => !open && setForm(null)}
        onSaved={(saved) => setDetailId(saved.id)}
      />
    </>
  );
};

/** One page for both document kinds; only the permission, labels, contact kind and `vendor_ref` differ. */
const DocumentsPage: React.FC<{ kind: DocKind }> = ({ kind }) => {
  const { t } = useI18n();
  return (
    <FinanceGate permission={`finance.${kind}.read`} title={t(`finance.nav.${kind}`)} description={t(`finance.links.${kind}`)}>
      <Documents kind={kind} />
    </FinanceGate>
  );
};

export const InvoicesPage: React.FC = () => <DocumentsPage kind="invoices" />;
export const BillsPage: React.FC = () => <DocumentsPage kind="bills" />;
