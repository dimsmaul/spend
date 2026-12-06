import React, { useState } from "react";
import { Loader2, Lock, LockOpen, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { ErrorAlert, LabeledInput } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { useFinance } from "../hooks/use-finance";
import { useCreateFiscalYear, useFiscalYears, useUpdateFiscalYear } from "../query/queries";

const year = new Date().getFullYear();

const CreateForm: React.FC<{ tenantId: string; onDone: () => void }> = ({ tenantId, onDone }) => {
  const { t } = useI18n();
  const create = useCreateFiscalYear(tenantId);
  const [name, setName] = useState(`FY ${year}`);
  const [start, setStart] = useState(`${year}-01-01`);
  const [end, setEnd] = useState(`${year}-12-31`);
  const valid = !!name.trim() && !!start && !!end && start < end;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate({ name: name.trim(), start_date: start, end_date: end }, { onSuccess: onDone });
      }}
    >
      <LabeledInput id="fy-name" label={t("finance.fy.name")} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledInput id="fy-start" type="date" label={t("finance.fy.start")} value={start} onChange={(e) => setStart(e.target.value)} />
        <LabeledInput id="fy-end" type="date" label={t("finance.fy.end")} value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      {start && end && start >= end && <p className="text-xs text-destructive">{t("finance.errors.invalid_date")}</p>}
      <ErrorAlert error={create.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || create.isPending} className="gap-1.5">
          {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common.create")}
        </Button>
      </div>
    </form>
  );
};

const FiscalYears: React.FC = () => {
  const { t, formatDate } = useI18n();
  const confirm = useConfirm();
  const { tenantId, can } = useFinance();
  const years = useFiscalYears(tenantId);
  const update = useUpdateFiscalYear(tenantId);
  const canManage = can("finance.periods.manage");
  const [open, setOpen] = useState(false);
  const items = years.data?.items ?? [];

  return (
    <>
      <div className="flex justify-end">
        {canManage && (
          <Button size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("finance.fy.add")}
          </Button>
        )}
      </div>
      <ErrorAlert error={years.error ?? update.error} />
      {years.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.fy.empty")}</p>}
      {items.length > 0 && (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.fy.name")}</TableHead>
                  <TableHead>{t("finance.fy.period")}</TableHead>
                  <TableHead>{t("finance.fy.status")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((fy) => (
                  <TableRow key={fy.id} data-testid={`fy-${fy.id}`}>
                    <TableCell className="font-medium">{fy.name}</TableCell>
                    <TableCell>
                      {formatDate(fy.start_date)} - {formatDate(fy.end_date)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={fy.status === "OPEN" ? "default" : "secondary"}>{t(`finance.fy.status_${fy.status}`)}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5"
                          disabled={update.isPending}
                          onClick={async () => {
                            if (fy.status === "OPEN") {
                              if (!(await confirm(t("finance.fy.confirmClose", { name: fy.name }), { confirmLabel: t("finance.fy.close") }))) return;
                              update.mutate({ id: fy.id, status: "CLOSED" });
                            } else update.mutate({ id: fy.id, status: "OPEN" });
                          }}
                        >
                          {fy.status === "OPEN" ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
                          {fy.status === "OPEN" ? t("finance.fy.close") : t("finance.fy.reopen")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("finance.fy.createTitle")}</DialogTitle>
            <DialogDescription>{t("finance.fy.createDesc")}</DialogDescription>
          </DialogHeader>
          {open && <CreateForm tenantId={tenantId} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
};

export const FiscalYearsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.journals.read" title={t("finance.nav.fiscalYears")} description={t("finance.links.fiscalYears")}>
      <FiscalYears />
    </FinanceGate>
  );
};

export default FiscalYearsPage;
