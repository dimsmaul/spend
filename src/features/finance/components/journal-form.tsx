import React, { useState } from "react";
import { CheckCircle2, Loader2, Plus, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { lineTotals, lineValid, type DraftLine } from "../journal-math";
import { useMoney } from "../hooks/use-finance";
import { useCreateJournal, useUpdateJournal } from "../query/queries";
import type { Account, JournalDetail } from "../types";
import { AccountSelect, ErrorAlert, LabeledInput } from "./fields";
import { num } from "./helpers";

const blank = (): DraftLine => ({ account_id: "", debit: "", credit: "", memo: "" });
const today = () => new Date().toISOString().slice(0, 10);

interface Props {
  tenantId: string;
  accounts: Account[];
  /** The draft to edit; null creates one. */
  journal: JournalDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (journal: JournalDetail) => void;
}

const Form: React.FC<Omit<Props, "open">> = ({ tenantId, accounts, journal, onOpenChange, onSaved }) => {
  const { t } = useI18n();
  const money = useMoney();
  const create = useCreateJournal(tenantId);
  const update = useUpdateJournal(tenantId);
  const [date, setDate] = useState(journal?.date ?? today());
  const [memo, setMemo] = useState(journal?.memo ?? "");
  const [lines, setLines] = useState<DraftLine[]>(
    journal?.lines.map((l) => ({
      account_id: l.account_id,
      debit: l.debit ? String(l.debit) : "",
      credit: l.credit ? String(l.credit) : "",
      memo: l.memo ?? "",
    })) ?? [blank(), blank()],
  );
  const mutation = journal ? update : create;
  const totals = lineTotals(lines);
  const valid = !!date && lines.length >= 2 && lines.every(lineValid);

  const patch = (i: number, change: Partial<DraftLine>) =>
    setLines((all) => all.map((l, j) => (j === i ? { ...l, ...change } : l)));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      date,
      memo: memo.trim() || null,
      lines: lines.map((l) => ({
        account_id: l.account_id,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        memo: l.memo.trim() || null,
      })),
    };
    const done = {
      onSuccess: (saved: JournalDetail) => {
        onSaved?.(saved);
        onOpenChange(false);
      },
    };
    if (journal) update.mutate({ id: journal.id, body }, done);
    else create.mutate(body, done);
  };

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <LabeledInput id="journal-date" type="date" label={t("finance.journals.date")} value={date} onChange={(e) => setDate(e.target.value)} />
        <LabeledInput id="journal-memo" label={t("finance.journals.memo")} value={memo} onChange={(e) => setMemo(e.target.value)} />
      </div>

      <div className="space-y-2" data-testid="journal-lines">
        {lines.map((line, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_8rem_8rem_auto]" data-testid={`journal-line-${i}`}>
            <AccountSelect
              label={`${t("finance.journals.account")} ${i + 1}`}
              accounts={accounts}
              value={line.account_id}
              onChange={(id) => patch(i, { account_id: id })}
            />
            <Input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              aria-label={`${t("finance.journals.debit")} ${i + 1}`}
              placeholder={t("finance.journals.debit")}
              className={num}
              value={line.debit}
              onChange={(e) => patch(i, { debit: e.target.value, credit: e.target.value ? "" : line.credit })}
            />
            <Input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              aria-label={`${t("finance.journals.credit")} ${i + 1}`}
              placeholder={t("finance.journals.credit")}
              className={num}
              value={line.credit}
              onChange={(e) => patch(i, { credit: e.target.value, debit: e.target.value ? "" : line.debit })}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`${t("finance.journals.removeLine")} ${i + 1}`}
              disabled={lines.length <= 2}
              onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <Input
              className="sm:col-span-4"
              aria-label={`${t("finance.journals.lineMemo")} ${i + 1}`}
              placeholder={t("finance.journals.lineMemo")}
              value={line.memo}
              onChange={(e) => patch(i, { memo: e.target.value })}
            />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setLines((all) => [...all, blank()])}>
          <Plus className="h-4 w-4" />
          {t("finance.journals.addLine")}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm" data-testid="journal-totals">
        <span>
          {t("finance.journals.debit")}: <strong data-testid="total-debit" className="tabular-nums">{money(totals.debit)}</strong>
        </span>
        <span>
          {t("finance.journals.credit")}: <strong data-testid="total-credit" className="tabular-nums">{money(totals.credit)}</strong>
        </span>
        <span
          data-testid="balanced-state"
          data-balanced={totals.balanced}
          className={`flex items-center gap-1 ${totals.balanced ? "text-green-600" : "text-destructive"}`}
        >
          {totals.balanced ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {totals.balanced
            ? t("finance.journals.balanced")
            : t("finance.journals.unbalanced", { diff: money(Math.abs(totals.debit - totals.credit)) })}
        </span>
      </div>

      <ErrorAlert error={mutation.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || mutation.isPending} className="gap-1.5">
          {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("finance.journals.saveDraft")}
        </Button>
      </div>
    </form>
  );
};

/** Create a draft journal, or edit one. The balanced check here is advisory; posting is checked by the service. */
export const JournalFormDialog: React.FC<Props> = ({ open, ...props }) => {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{props.journal ? t("finance.journals.editTitle") : t("finance.journals.createTitle")}</DialogTitle>
          <DialogDescription>{t("finance.journals.formDesc")}</DialogDescription>
        </DialogHeader>
        {open && <Form key={props.journal?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
};
