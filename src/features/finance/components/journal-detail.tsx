import React, { useState } from "react";
import { Ban, Pencil, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { useFinance, useMoney } from "../hooks/use-finance";
import { useDeleteJournal, useJournal, usePostJournal, useVoidJournal } from "../query/queries";
import type { JournalDetail } from "../types";
import { ErrorAlert, LabeledInput } from "./fields";
import { num } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);

const Body: React.FC<{ journal: JournalDetail; onEdit: (j: JournalDetail) => void; onClose: () => void }> = ({
  journal,
  onEdit,
  onClose,
}) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const confirm = useConfirm();
  const { tenantId, can } = useFinance();
  const post = usePostJournal(tenantId);
  const voidJournal = useVoidJournal(tenantId);
  const remove = useDeleteJournal(tenantId);
  const [voiding, setVoiding] = useState(false);
  const [voidDate, setVoidDate] = useState(today());

  const manual = journal.source_type === "MANUAL";
  const canManage = can("finance.journals.manage") && manual;
  const debit = journal.lines.reduce((s, l) => s + Number(l.debit), 0);
  const credit = journal.lines.reduce((s, l) => s + Number(l.credit), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={journal.status === "POSTED" ? "default" : "secondary"}>{t(`finance.journals.status_${journal.status}`)}</Badge>
        <Badge variant="outline">{t(`finance.journals.source_${journal.source_type}`)}</Badge>
        <span className="text-muted-foreground">{formatDate(journal.date)}</span>
        {journal.memo && <span>{journal.memo}</span>}
      </div>
      {!manual && <p className="text-xs text-muted-foreground">{t("finance.journals.readOnly")}</p>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("finance.journals.account")}</TableHead>
            <TableHead>{t("finance.journals.lineMemo")}</TableHead>
            <TableHead className={num}>{t("finance.journals.debit")}</TableHead>
            <TableHead className={num}>{t("finance.journals.credit")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {journal.lines.map((l, i) => (
            <TableRow key={l.id ?? i}>
              <TableCell>{l.account ? `${l.account.code} ${l.account.name}` : l.account_id}</TableCell>
              <TableCell>{l.memo}</TableCell>
              <TableCell className={num}>{Number(l.debit) ? money(l.debit) : ""}</TableCell>
              <TableCell className={num}>{Number(l.credit) ? money(l.credit) : ""}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>{t("finance.total")}</TableCell>
            <TableCell className={num}>{money(debit)}</TableCell>
            <TableCell className={num}>{money(credit)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>

      <ErrorAlert error={post.error ?? voidJournal.error ?? remove.error} />

      {canManage && journal.status === "DRAFT" && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-destructive hover:text-destructive"
            disabled={remove.isPending}
            onClick={async () => {
              if (!(await confirm(t("finance.journals.confirmDelete")))) return;
              remove.mutate(journal.id, { onSuccess: onClose });
            }}
          >
            <Trash2 className="h-4 w-4" />
            {t("common.delete")}
          </Button>
          {can("finance.accounts.read") && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onEdit(journal)}>
              <Pencil className="h-4 w-4" />
              {t("common.edit")}
            </Button>
          )}
          <Button size="sm" className="gap-1.5" disabled={post.isPending} onClick={() => post.mutate(journal.id)}>
            <Send className="h-4 w-4" />
            {t("finance.journals.post")}
          </Button>
        </div>
      )}

      {canManage && journal.status === "POSTED" && (
        <div className="flex flex-wrap items-end justify-end gap-2">
          {voiding && (
            <>
              <LabeledInput
                id="void-date"
                type="date"
                label={t("finance.journals.voidDate")}
                value={voidDate}
                onChange={(e) => setVoidDate(e.target.value)}
                className="w-40"
              />
              <Button
                size="sm"
                variant="destructive"
                disabled={!voidDate || voidJournal.isPending}
                onClick={() => voidJournal.mutate({ id: journal.id, date: voidDate }, { onSuccess: onClose })}
              >
                {t("finance.journals.confirmVoid")}
              </Button>
            </>
          )}
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setVoiding((v) => !v)}>
            <Ban className="h-4 w-4" />
            {t("finance.journals.void")}
          </Button>
        </div>
      )}
      {voiding && <p className="text-xs text-muted-foreground">{t("finance.journals.voidHint")}</p>}
    </div>
  );
};

/** One journal with its lines, and (for manual ones) post / edit / delete / void. */
export const JournalDetailDialog: React.FC<{
  tenantId: string;
  id: string | null;
  onClose: () => void;
  onEdit: (j: JournalDetail) => void;
}> = ({ tenantId, id, onClose, onEdit }) => {
  const { t } = useI18n();
  const journal = useJournal(tenantId, id);
  return (
    <Dialog open={!!id} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{journal.data?.number ?? t("finance.journals.draft")}</DialogTitle>
          <DialogDescription>{t("finance.journals.detailDesc")}</DialogDescription>
        </DialogHeader>
        <ErrorAlert error={journal.error} />
        {journal.data && <Body key={`${journal.data.id}:${journal.data.status}`} journal={journal.data} onEdit={onEdit} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
};
