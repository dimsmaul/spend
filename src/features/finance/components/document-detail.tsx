import React, { useState } from "react";
import { Ban, HandCoins, Pencil, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { outstanding } from "../document-math";
import { useFinance, useMoney } from "../hooks/use-finance";
import {
  useDeleteDocument,
  useDocument,
  usePayDocument,
  usePostDocument,
  useVoidDocument,
  useVoidPayment,
} from "../query/queries";
import type { Account, DocDetail, DocKind } from "../types";
import { DocStatusBadge } from "./doc-status-badge";
import { AccountSelect, ErrorAlert, LabeledInput } from "./fields";
import { num } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);

const PaymentForm: React.FC<{
  tenantId: string;
  kind: DocKind;
  doc: DocDetail;
  cashAccounts: Account[];
  onDone: () => void;
}> = ({ tenantId, kind, doc, cashAccounts, onDone }) => {
  const { t } = useI18n();
  const money = useMoney();
  const pay = usePayDocument(tenantId, kind);
  const left = outstanding(doc);
  // the withholding still to settle; the cash is whatever remains of the outstanding
  const whtCap = Number(doc.wht_amount) - Number(doc.wht_settled);
  const whtLeft = Math.max(0, Math.min(left, whtCap));
  const [date, setDate] = useState(today());
  const [cash, setCash] = useState(cashAccounts[0]?.id ?? "");
  const [amount, setAmount] = useState(String(Math.round((left - whtLeft) * 100) / 100));
  const [wht, setWht] = useState(String(whtLeft));

  const total = (Number(amount) || 0) + (Number(wht) || 0);
  const whtOver = (Number(wht) || 0) > Math.max(0, whtCap) + 1e-6;
  const valid =
    !!date && !!cash && Number(amount) >= 0 && Number(wht) >= 0 && total > 0 && total <= left + 1e-6 && !whtOver;

  return (
    <form
      className="space-y-3 rounded-lg border p-3"
      data-testid="payment-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        pay.mutate(
          { id: doc.id, body: { date, amount: Number(amount) || 0, wht_amount: Number(wht) || 0, cash_account_id: cash } },
          { onSuccess: onDone },
        );
      }}
    >
      <p className="text-sm">
        {t("finance.documents.outstanding")}: <strong data-testid="payment-outstanding" className="tabular-nums">{money(left)}</strong>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledInput id="pay-date" type="date" label={t("finance.documents.paymentDate")} value={date} onChange={(e) => setDate(e.target.value)} />
        <AccountSelect label={t("finance.documents.cashAccount")} accounts={cashAccounts} value={cash} onChange={setCash} />
        <LabeledInput id="pay-amount" type="number" min="0" step="0.01" label={t("finance.documents.paymentAmount")} className={num} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <LabeledInput id="pay-wht" type="number" min="0" step="0.01" label={t("finance.documents.paymentWht")} className={num} value={wht} onChange={(e) => setWht(e.target.value)} />
      </div>
      {total > left + 1e-6 && <p className="text-xs text-destructive">{t("finance.errors.payment_exceeds_outstanding")}</p>}
      {whtOver && <p className="text-xs text-destructive">{t("finance.errors.wht_exceeds_document")}</p>}
      <ErrorAlert error={pay.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || pay.isPending}>
          {t("finance.documents.recordPayment")}
        </Button>
      </div>
    </form>
  );
};

const Body: React.FC<{
  doc: DocDetail;
  kind: DocKind;
  accounts: Account[];
  onEdit: (d: DocDetail) => void;
  onClose: () => void;
}> = ({ doc, kind, accounts, onEdit, onClose }) => {
  const { t, formatDate } = useI18n();
  const money = useMoney();
  const confirm = useConfirm();
  const { tenantId, can } = useFinance();
  const post = usePostDocument(tenantId, kind);
  const voidDoc = useVoidDocument(tenantId, kind);
  const remove = useDeleteDocument(tenantId, kind);
  const [voiding, setVoiding] = useState(false);
  const [voidDate, setVoidDate] = useState(today());
  const [paying, setPaying] = useState(false);
  const voidPayment = useVoidPayment(tenantId, kind);
  const [voidingPayment, setVoidingPayment] = useState<string | null>(null);
  const [paymentVoidDate, setPaymentVoidDate] = useState(today());

  const canManage = can(`finance.${kind}.manage`);
  const canAccounts = can("finance.accounts.read");
  const canPayments = can("finance.payments.manage");
  const left = outstanding(doc);
  const canPay = canPayments && canAccounts && (doc.status === "POSTED" || doc.status === "PARTIAL") && left > 0;
  // editing and payments need the account pickers, which need finance.accounts.read
  const needsAccounts = !canAccounts && (canPayments || (canManage && doc.status === "DRAFT"));
  const hasActivePayment = doc.payments.some((p) => p.status !== "VOID");
  const accountName = (id: string) => {
    const a = accounts.find((x) => x.id === id);
    return a ? `${a.code} ${a.name}` : id;
  };
  const cashAccounts = accounts.filter((a) => a.type === "ASSET" && a.is_active);
  const row = (label: string, value: number, testid?: string) => (
    <div className="flex justify-between gap-6">
      <span className="text-muted-foreground">{label}</span>
      <span data-testid={testid} className="tabular-nums">{money(value)}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <DocStatusBadge status={doc.status} />
        <span>{doc.contact?.name}</span>
        <span className="text-muted-foreground">
          {formatDate(doc.date)} · {t("finance.documents.dueDate")} {formatDate(doc.due_date)}
        </span>
        {doc.vendor_ref && <span className="text-muted-foreground">{t("finance.bills.vendorRef")}: {doc.vendor_ref}</span>}
      </div>
      {doc.memo && <p className="text-sm">{doc.memo}</p>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("finance.documents.description")}</TableHead>
            <TableHead>{t("finance.documents.account")}</TableHead>
            <TableHead className={num}>{t("finance.documents.qty")}</TableHead>
            <TableHead className={num}>{t("finance.documents.unitPrice")}</TableHead>
            <TableHead className={num}>{t("finance.documents.amount")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {doc.lines.map((l, i) => (
            <TableRow key={l.id ?? i}>
              <TableCell>{l.description}</TableCell>
              <TableCell>{accountName(l.account_id)}</TableCell>
              <TableCell className={num}>{Number(l.qty)}</TableCell>
              <TableCell className={num}>{money(l.unit_price)}</TableCell>
              <TableCell className={num}>{money(l.amount ?? Number(l.qty) * Number(l.unit_price))}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="ml-auto w-full space-y-1 text-sm sm:w-80" data-testid="doc-totals">
        {row(t("finance.documents.subtotal"), doc.subtotal)}
        {row(t("finance.documents.dpp"), doc.dpp)}
        {row(t("finance.documents.ppn"), doc.ppn)}
        {row(t("finance.total"), doc.total)}
        {doc.wht_type !== "NONE" && row(`${t("finance.documents.wht")} (${t(`finance.documents.wht_${doc.wht_type}`)})`, doc.wht_amount)}
        {row(t("finance.documents.paid"), doc.paid_amount)}
        {row(t("finance.documents.outstanding"), left, "doc-outstanding")}
      </div>

      {doc.payments.length > 0 && (
        <div data-testid="doc-payments">
          <h3 className="mb-1 text-sm font-medium">{t("finance.documents.payments")}</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("finance.documents.paymentDate")}</TableHead>
                <TableHead>{t("finance.documents.cashAccount")}</TableHead>
                <TableHead className={num}>{t("finance.documents.paymentAmount")}</TableHead>
                <TableHead className={num}>{t("finance.documents.paymentWht")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {doc.payments.map((p) => {
                const isVoid = p.status === "VOID";
                return (
                  <TableRow key={p.id} data-testid={`payment-${p.id}`} className={isVoid ? "text-muted-foreground line-through" : undefined}>
                    <TableCell>{formatDate(p.date)}</TableCell>
                    <TableCell>{accountName(p.cash_account_id)}</TableCell>
                    <TableCell className={num}>{money(p.amount)}</TableCell>
                    <TableCell className={num}>{money(p.wht_amount)}</TableCell>
                    <TableCell className="no-underline">
                      {isVoid ? (
                        <Badge variant="secondary" className="no-underline">{t("finance.documents.paymentVoid")}</Badge>
                      ) : (
                        canPayments && (
                          <div className="flex flex-wrap items-end justify-end gap-2">
                            {voidingPayment === p.id && (
                              <>
                                <Input
                                  type="date"
                                  aria-label={t("finance.documents.voidDate")}
                                  value={paymentVoidDate}
                                  onChange={(e) => setPaymentVoidDate(e.target.value)}
                                  className="w-36"
                                />
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={!paymentVoidDate || voidPayment.isPending}
                                  onClick={() =>
                                    voidPayment.mutate(
                                      { id: doc.id, paymentId: p.id, date: paymentVoidDate },
                                      { onSuccess: () => setVoidingPayment(null) },
                                    )
                                  }
                                >
                                  {t("finance.documents.confirmVoidPayment")}
                                </Button>
                              </>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              data-testid={`void-payment-${p.id}`}
                              onClick={() => setVoidingPayment((v) => (v === p.id ? null : p.id))}
                            >
                              {t("finance.documents.voidPayment")}
                            </Button>
                          </div>
                        )
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <ErrorAlert error={post.error ?? voidDoc.error ?? remove.error ?? voidPayment.error} />
      {needsAccounts && (
        <p data-testid="needs-accounts" className="text-xs text-muted-foreground">
          {t("finance.documents.needsAccounts")}
        </p>
      )}

      {paying && canPay && (
        <PaymentForm tenantId={tenantId} kind={kind} doc={doc} cashAccounts={cashAccounts} onDone={() => setPaying(false)} />
      )}

      <div className="flex flex-wrap items-end justify-end gap-2">
        {canPay && !paying && (
          <Button size="sm" className="gap-1.5" onClick={() => setPaying(true)}>
            <HandCoins className="h-4 w-4" />
            {t("finance.documents.recordPayment")}
          </Button>
        )}
        {canManage && doc.status === "DRAFT" && (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-destructive hover:text-destructive"
              disabled={remove.isPending}
              onClick={async () => {
                if (!(await confirm(t("finance.documents.confirmDelete")))) return;
                remove.mutate(doc.id, { onSuccess: onClose });
              }}
            >
              <Trash2 className="h-4 w-4" />
              {t("common.delete")}
            </Button>
            {canAccounts && (
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onEdit(doc)}>
                <Pencil className="h-4 w-4" />
                {t("common.edit")}
              </Button>
            )}
            <Button size="sm" className="gap-1.5" disabled={post.isPending} onClick={() => post.mutate(doc.id)}>
              <Send className="h-4 w-4" />
              {t("finance.documents.post")}
            </Button>
          </>
        )}
        {canManage && doc.status === "POSTED" && !hasActivePayment && (
          <>
            {voiding && (
              <>
                <LabeledInput id="void-date" type="date" label={t("finance.documents.voidDate")} value={voidDate} onChange={(e) => setVoidDate(e.target.value)} className="w-40" />
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={!voidDate || voidDoc.isPending}
                  onClick={() => voidDoc.mutate({ id: doc.id, date: voidDate }, { onSuccess: () => setVoiding(false) })}
                >
                  {t("finance.documents.confirmVoid")}
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setVoiding((v) => !v)}>
              <Ban className="h-4 w-4" />
              {t("finance.documents.void")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

/** One invoice or bill: lines, totals, payments and the actions its status and the user's permissions allow. */
export const DocumentDetailDialog: React.FC<{
  tenantId: string;
  kind: DocKind;
  id: string | null;
  accounts: Account[];
  onClose: () => void;
  onEdit: (d: DocDetail) => void;
}> = ({ tenantId, kind, id, accounts, onClose, onEdit }) => {
  const { t } = useI18n();
  const doc = useDocument(tenantId, kind, id);
  return (
    <Dialog open={!!id} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{doc.data?.number ?? t("finance.documents.draft")}</DialogTitle>
          <DialogDescription>{t(`finance.${kind}.detailDesc`)}</DialogDescription>
        </DialogHeader>
        <ErrorAlert error={doc.error} />
        {doc.data && <Body key={`${doc.data.id}:${doc.data.status}`} doc={doc.data} kind={kind} accounts={accounts} onEdit={onEdit} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
};
