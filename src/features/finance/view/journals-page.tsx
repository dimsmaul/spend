import React, { useState } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListPagination } from "@/components/list-pagination";
import { useI18n } from "@/i18n/useI18n";
import { ErrorAlert, LabeledInput, LabeledSelect } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { JournalDetailDialog } from "../components/journal-detail";
import { JournalFormDialog } from "../components/journal-form";
import { useFinance } from "../hooks/use-finance";
import { JOURNAL_PAGE_SIZE, useAccounts, useJournals } from "../query/queries";
import { JOURNAL_SOURCES, JOURNAL_STATUSES, type JournalDetail } from "../types";

const ALL = "all";

const Journals: React.FC = () => {
  const { t, formatDate } = useI18n();
  const { tenantId, can } = useFinance();
  const canManage = can("finance.journals.manage");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState<{ journal: JournalDetail | null } | null>(null);

  const journals = useJournals(tenantId, {
    from,
    to,
    status: status === ALL ? undefined : status,
    source_type: source === ALL ? undefined : source,
    page,
  });
  // the line editor needs the accounts list (readable with finance.accounts.read)
  const accounts = useAccounts(tenantId, canManage && can("finance.accounts.read"));
  const items = journals.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((journals.data?.total ?? 0) / JOURNAL_PAGE_SIZE));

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
          label={t("finance.journals.status")}
          value={status}
          onChange={filter(setStatus)}
          className="w-36"
          options={[{ value: ALL, label: t("common.all") }, ...JOURNAL_STATUSES.map((s) => ({ value: s, label: t(`finance.journals.status_${s}`) }))]}
        />
        <LabeledSelect
          label={t("finance.journals.source")}
          value={source}
          onChange={filter(setSource)}
          className="w-44"
          options={[{ value: ALL, label: t("common.all") }, ...JOURNAL_SOURCES.map((s) => ({ value: s, label: t(`finance.journals.source_${s}`) }))]}
        />
        {canManage && can("finance.accounts.read") && (
          <Button size="sm" className="ml-auto gap-1.5" onClick={() => setForm({ journal: null })} disabled={!accounts.data}>
            <Plus className="h-4 w-4" />
            {t("finance.journals.add")}
          </Button>
        )}
      </div>
      {canManage && !can("finance.accounts.read") && (
        <p data-testid="needs-accounts" className="text-xs text-muted-foreground">
          {t("finance.documents.needsAccounts")}
        </p>
      )}

      <ErrorAlert error={journals.error} />
      {journals.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.journals.empty")}</p>}
      {items.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.journals.number")}</TableHead>
                  <TableHead>{t("finance.journals.date")}</TableHead>
                  <TableHead>{t("finance.journals.memo")}</TableHead>
                  <TableHead>{t("finance.journals.source")}</TableHead>
                  <TableHead>{t("finance.journals.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((j) => (
                  <TableRow key={j.id} data-testid={`journal-${j.id}`}>
                    <TableCell>
                      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setDetailId(j.id)}>
                        {j.number ?? t("finance.journals.draft")}
                      </Button>
                    </TableCell>
                    <TableCell>{formatDate(j.date)}</TableCell>
                    <TableCell className="max-w-64 truncate">{j.memo}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{t(`finance.journals.source_${j.source_type}`)}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={j.status === "POSTED" ? "default" : "secondary"}>{t(`finance.journals.status_${j.status}`)}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <ListPagination page={page} pageCount={pageCount} onPageChange={setPage} />

      <JournalDetailDialog
        tenantId={tenantId}
        id={detailId}
        onClose={() => setDetailId(null)}
        onEdit={(journal) => {
          setDetailId(null);
          setForm({ journal });
        }}
      />
      <JournalFormDialog
        tenantId={tenantId}
        accounts={accounts.data?.items ?? []}
        journal={form?.journal ?? null}
        open={!!form}
        onOpenChange={(open) => !open && setForm(null)}
        onSaved={(saved) => setDetailId(saved.id)}
      />
    </>
  );
};

export const JournalsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.journals.read" title={t("finance.nav.journals")} description={t("finance.links.journals")}>
      <Journals />
    </FinanceGate>
  );
};

export default JournalsPage;
