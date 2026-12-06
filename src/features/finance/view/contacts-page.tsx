import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListPagination } from "@/components/list-pagination";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { ContactDialog } from "../components/contact-dialog";
import { ErrorAlert, LabeledInput, LabeledSelect } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { useFinance } from "../hooks/use-finance";
import { LIST_PAGE_SIZE, useContacts, useDeleteContact, useUpdateContact } from "../query/queries";
import { CONTACT_KINDS, type Contact } from "../types";

const ALL = "all";

const Contacts: React.FC = () => {
  const { t } = useI18n();
  const confirm = useConfirm();
  const { tenantId, can } = useFinance();
  const canManage = can("finance.contacts.manage");
  const [kind, setKind] = useState(ALL);
  const [active, setActive] = useState(ALL);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const contacts = useContacts(tenantId, {
    kind: kind === ALL ? undefined : kind,
    active: active === ALL ? undefined : active,
    q: q.trim(),
    page,
  });
  const remove = useDeleteContact(tenantId);
  const update = useUpdateContact(tenantId);
  const items = contacts.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((contacts.data?.total ?? 0) / LIST_PAGE_SIZE));

  // any filter change goes back to page 1
  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const openDialog = (c: Contact | null) => {
    setEditing(c);
    setOpen(true);
  };

  const onDelete = async (c: Contact) => {
    setActionError(null);
    if (!(await confirm(t("finance.contacts.confirmDelete", { name: c.name })))) return;
    try {
      await remove.mutateAsync(c.id);
    } catch (error) {
      // referenced by an invoice or bill: offer to deactivate instead
      if (error instanceof Error && error.message === "contact_in_use") {
        if (await confirm(t("finance.contacts.confirmDeactivate", { name: c.name }), { confirmLabel: t("finance.contacts.deactivate") })) {
          update.mutate({ id: c.id, body: { is_active: false } });
        }
      } else setActionError(error);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <LabeledInput id="contact-search" label={t("common.search")} value={q} onChange={(e) => filter(setQ)(e.target.value)} className="w-48" />
        <LabeledSelect
          label={t("finance.contacts.kind")}
          value={kind}
          onChange={filter(setKind)}
          className="w-40"
          options={[{ value: ALL, label: t("common.all") }, ...CONTACT_KINDS.map((k) => ({ value: k, label: t(`finance.contacts.kind_${k}`) }))]}
        />
        <LabeledSelect
          label={t("finance.contacts.status")}
          value={active}
          onChange={filter(setActive)}
          className="w-36"
          options={[
            { value: ALL, label: t("common.all") },
            { value: "true", label: t("finance.contacts.active") },
            { value: "false", label: t("finance.contacts.inactive") },
          ]}
        />
        {canManage && (
          <Button size="sm" className="ml-auto gap-1.5" onClick={() => openDialog(null)}>
            <Plus className="h-4 w-4" />
            {t("finance.contacts.add")}
          </Button>
        )}
      </div>

      <ErrorAlert error={contacts.error ?? actionError ?? update.error} />
      {contacts.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.contacts.empty")}</p>}
      {items.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.contacts.name")}</TableHead>
                  <TableHead>{t("finance.contacts.kind")}</TableHead>
                  <TableHead>{t("finance.contacts.npwp")}</TableHead>
                  <TableHead>{t("finance.contacts.email")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => (
                  <TableRow key={c.id} data-testid={`contact-${c.id}`}>
                    <TableCell>
                      {c.name}
                      {!c.is_active && (
                        <Badge variant="secondary" className="ml-2">
                          {t("finance.contacts.inactive")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{t(`finance.contacts.kind_${c.kind}`)}</Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{c.npwp}</TableCell>
                    <TableCell>{c.email}</TableCell>
                    <TableCell className="text-right">
                      {canManage && (
                        <>
                          <Button variant="ghost" size="sm" aria-label={`${t("common.edit")} ${c.name}`} onClick={() => openDialog(c)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            aria-label={`${t("common.delete")} ${c.name}`}
                            onClick={() => onDelete(c)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <ListPagination page={page} pageCount={pageCount} onPageChange={setPage} />
      <ContactDialog tenantId={tenantId} contact={editing} open={open} onOpenChange={setOpen} />
    </>
  );
};

export const ContactsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.contacts.read" title={t("finance.nav.contacts")} description={t("finance.links.contacts")}>
      <Contacts />
    </FinanceGate>
  );
};

export default ContactsPage;
