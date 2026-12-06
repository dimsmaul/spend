import React, { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { computeDocument, type PpnMode, type WhtKind } from "../document-math";
import { useFinance, useMoney } from "../hooks/use-finance";
import { PICKER_PAGE_SIZE, useContacts, useCreateDocument, useUpdateDocument, useWhtPresets } from "../query/queries";
import type { Account, DocDetail, DocInput, DocKind } from "../types";
import { AccountSelect, ErrorAlert, LabeledInput, LabeledSelect } from "./fields";
import { num } from "./helpers";

const PPN_MODES: PpnMode[] = ["NONE", "DPP_NILAI_LAIN", "FULL"];
const WHT_KINDS: WhtKind[] = ["NONE", "PPH23", "PPH4_2"];
const CUSTOM = "custom";

interface DraftLine {
  description: string;
  qty: string;
  unit_price: string;
  account_id: string;
}
const blank = (): DraftLine => ({ description: "", qty: "1", unit_price: "", account_id: "" });
const today = () => new Date().toISOString().slice(0, 10);
/** A fraction (0.0175) as percent text ("1.75"), and back, without float noise. */
const toPercent = (fraction: number) => (fraction ? String(Number((fraction * 100).toFixed(2))) : "");
const toFraction = (percent: string) => Number((Number(percent) / 100).toFixed(4)) || 0;

interface Props {
  tenantId: string;
  kind: DocKind;
  accounts: Account[];
  /** The draft to edit; null creates one. */
  document: DocDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (doc: DocDetail) => void;
}

const Form: React.FC<Omit<Props, "open">> = ({ tenantId, kind, accounts, document: doc, onOpenChange, onSaved }) => {
  const { t } = useI18n();
  const money = useMoney();
  const { can } = useFinance();
  const bill = kind === "bills";
  const create = useCreateDocument(tenantId, kind);
  const update = useUpdateDocument(tenantId, kind);
  // customers for invoices, vendors for bills (the service also returns BOTH)
  const contacts = useContacts(tenantId, { kind: bill ? "VENDOR" : "CUSTOMER", active: "true" }, PICKER_PAGE_SIZE);
  // presets need finance.tax.read; without it the type and rate are typed in
  const presets = useWhtPresets(tenantId, can("finance.tax.read"));

  const [contactId, setContactId] = useState(doc?.contact_id ?? "");
  const [date, setDate] = useState(doc?.date ?? today());
  const [dueDate, setDueDate] = useState(doc?.due_date ?? doc?.date ?? today());
  const [vendorRef, setVendorRef] = useState(doc?.vendor_ref ?? "");
  const [ppnMode, setPpnMode] = useState<PpnMode>(doc?.ppn_mode ?? "NONE");
  const [whtType, setWhtType] = useState<WhtKind>(doc?.wht_type ?? "NONE");
  const [whtPercent, setWhtPercent] = useState(toPercent(Number(doc?.wht_rate ?? 0)));
  const [preset, setPreset] = useState(doc?.wht_preset || CUSTOM);
  const [memo, setMemo] = useState(doc?.memo ?? "");
  const [lines, setLines] = useState<DraftLine[]>(
    doc?.lines.map((l) => ({
      description: l.description,
      qty: String(l.qty),
      unit_price: String(l.unit_price),
      account_id: l.account_id,
    })) ?? [blank()],
  );
  const mutation = doc ? update : create;

  const patch = (i: number, change: Partial<DraftLine>) =>
    setLines((all) => all.map((l, j) => (j === i ? { ...l, ...change } : l)));
  const pickPreset = (key: string) => {
    setPreset(key);
    const p = presets.data?.items.find((x) => x.key === key);
    if (p) {
      setWhtType(p.wht_type);
      setWhtPercent(toPercent(p.rate));
    }
  };

  const whtRate = whtType === "NONE" ? 0 : toFraction(whtPercent);
  const preview = computeDocument(
    lines.map((l) => ({ qty: Number(l.qty) || 0, unit_price: Number(l.unit_price) || 0 })),
    ppnMode,
    whtType,
    whtRate,
  );
  const lineValid = (l: DraftLine) => !!l.description.trim() && Number(l.qty) > 0 && Number(l.unit_price) >= 0 && l.unit_price !== "" && !!l.account_id;
  const valid =
    !!contactId && !!date && !!dueDate && dueDate >= date && lines.length > 0 && lines.every(lineValid) && (whtType === "NONE" || whtRate > 0);

  const contactOptions = (contacts.data?.items ?? []).map((c) => ({ value: c.id, label: c.name }));
  // an inactive or paged-out contact on an existing draft stays selectable
  if (doc?.contact && !contactOptions.some((o) => o.value === doc.contact_id)) {
    contactOptions.unshift({ value: doc.contact_id, label: doc.contact.name });
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body: DocInput = {
      contact_id: contactId,
      date,
      due_date: dueDate,
      ppn_mode: ppnMode,
      wht_type: whtType,
      wht_rate: whtRate,
      wht_preset: whtType === "NONE" || preset === CUSTOM ? null : preset,
      memo: memo.trim() || null,
      ...(bill ? { vendor_ref: vendorRef.trim() || null } : {}),
      lines: lines.map((l) => ({
        description: l.description.trim(),
        qty: Number(l.qty),
        unit_price: Number(l.unit_price),
        account_id: l.account_id,
      })),
    };
    const done = {
      onSuccess: (saved: DocDetail) => {
        onSaved?.(saved);
        onOpenChange(false);
      },
    };
    if (doc) update.mutate({ id: doc.id, body }, done);
    else create.mutate(body, done);
  };

  const row = (label: string, value: number, testid: string) => (
    <div className="flex justify-between gap-6">
      <span className="text-muted-foreground">{label}</span>
      <strong data-testid={testid} className="tabular-nums">
        {money(value)}
      </strong>
    </div>
  );

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSelect
          label={t(bill ? "finance.bills.contact" : "finance.invoices.contact")}
          value={contactId}
          onChange={setContactId}
          options={contactOptions}
        />
        {bill && (
          <LabeledInput id="doc-vendor-ref" label={t("finance.bills.vendorRef")} value={vendorRef} onChange={(e) => setVendorRef(e.target.value)} />
        )}
        <LabeledInput id="doc-date" type="date" label={t("finance.documents.date")} value={date} onChange={(e) => setDate(e.target.value)} />
        <LabeledInput id="doc-due" type="date" label={t("finance.documents.dueDate")} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <LabeledSelect
          label={t("finance.documents.ppnMode")}
          value={ppnMode}
          onChange={(v) => setPpnMode(v as PpnMode)}
          options={PPN_MODES.map((m) => ({ value: m, label: t(`finance.documents.ppn_${m}`) }))}
        />
        {presets.data && (
          <LabeledSelect
            label={t("finance.documents.whtPreset")}
            value={preset}
            onChange={pickPreset}
            options={[
              { value: CUSTOM, label: t("finance.documents.whtCustom") },
              ...presets.data.items.map((p) => ({
                value: p.key,
                label: p.tax_object_code ? `${p.label} (${p.tax_object_code})` : p.label,
              })),
            ]}
          />
        )}
        <LabeledSelect
          label={t("finance.documents.whtType")}
          value={whtType}
          onChange={(v) => {
            setWhtType(v as WhtKind);
            setPreset(CUSTOM);
          }}
          options={WHT_KINDS.map((w) => ({ value: w, label: t(`finance.documents.wht_${w}`) }))}
        />
        <LabeledInput
          id="doc-wht-rate"
          type="number"
          min="0"
          max="100"
          step="0.01"
          inputMode="decimal"
          label={t("finance.documents.whtRate")}
          value={whtType === "NONE" ? "" : whtPercent}
          disabled={whtType === "NONE"}
          onChange={(e) => {
            setWhtPercent(e.target.value);
            setPreset(CUSTOM);
          }}
        />
      </div>

      <div className="space-y-2" data-testid="doc-lines">
        {lines.map((line, i) => (
          <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_5rem_8rem_auto]" data-testid={`doc-line-${i}`}>
            <Input
              aria-label={`${t("finance.documents.description")} ${i + 1}`}
              placeholder={t("finance.documents.description")}
              value={line.description}
              onChange={(e) => patch(i, { description: e.target.value })}
            />
            <Input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              aria-label={`${t("finance.documents.qty")} ${i + 1}`}
              placeholder={t("finance.documents.qty")}
              className={num}
              value={line.qty}
              onChange={(e) => patch(i, { qty: e.target.value })}
            />
            <Input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              aria-label={`${t("finance.documents.unitPrice")} ${i + 1}`}
              placeholder={t("finance.documents.unitPrice")}
              className={num}
              value={line.unit_price}
              onChange={(e) => patch(i, { unit_price: e.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`${t("finance.documents.removeLine")} ${i + 1}`}
              disabled={lines.length <= 1}
              onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <AccountSelect
              className="sm:col-span-4"
              label={`${t("finance.documents.account")} ${i + 1}`}
              accounts={accounts}
              value={line.account_id}
              onChange={(id) => patch(i, { account_id: id })}
            />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setLines((all) => [...all, blank()])}>
          <Plus className="h-4 w-4" />
          {t("finance.documents.addLine")}
        </Button>
      </div>

      <LabeledInput id="doc-memo" label={t("finance.documents.memo")} value={memo} onChange={(e) => setMemo(e.target.value)} />

      <div className="ml-auto w-full space-y-1 rounded-lg border p-3 text-sm sm:w-80" data-testid="doc-preview">
        {row(t("finance.documents.subtotal"), preview.subtotal, "preview-subtotal")}
        {row(t("finance.documents.dpp"), preview.dpp, "preview-dpp")}
        {row(t("finance.documents.ppn"), preview.ppn, "preview-ppn")}
        {row(t("finance.total"), preview.total, "preview-total")}
        {row(t("finance.documents.wht"), preview.wht, "preview-wht")}
        <p className="pt-1 text-xs text-muted-foreground">{t("finance.documents.previewHint")}</p>
      </div>

      <ErrorAlert error={mutation.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || mutation.isPending} className="gap-1.5">
          {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("finance.documents.saveDraft")}
        </Button>
      </div>
    </form>
  );
};

/** Create a draft invoice or bill, or edit one. The preview is advisory; the service computes the stored totals. */
export const DocumentFormDialog: React.FC<Props> = ({ open, ...props }) => {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t(`finance.${props.kind}.${props.document ? "editTitle" : "createTitle"}`)}</DialogTitle>
          <DialogDescription>{t("finance.documents.formDesc")}</DialogDescription>
        </DialogHeader>
        {open && <Form key={props.document?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
};
