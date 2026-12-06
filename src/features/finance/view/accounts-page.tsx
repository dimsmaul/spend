import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { AccountDialog } from "../components/account-dialog";
import { AccountMapping } from "../components/account-mapping";
import { ErrorAlert } from "../components/fields";
import { FinanceGate } from "../components/finance-gate";
import { useFinance } from "../hooks/use-finance";
import { useAccounts, useDeleteAccount, useUpdateAccount } from "../query/queries";
import { ACCOUNT_TYPES, type Account } from "../types";

const Accounts: React.FC = () => {
  const { t } = useI18n();
  const confirm = useConfirm();
  const { tenantId, can } = useFinance();
  const accounts = useAccounts(tenantId);
  const remove = useDeleteAccount(tenantId);
  const update = useUpdateAccount(tenantId);
  const canManage = can("finance.accounts.manage");
  const [editing, setEditing] = useState<Account | null>(null);
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);

  const items = accounts.data?.items ?? [];
  const openDialog = (account: Account | null) => {
    setEditing(account);
    setOpen(true);
  };

  const onDelete = async (a: Account) => {
    setActionError(null);
    if (!(await confirm(t("finance.accounts.confirmDelete", { name: a.name })))) return;
    try {
      await remove.mutateAsync(a.id);
    } catch (error) {
      // referenced by journals, children or the mapping: offer to deactivate instead
      if (error instanceof Error && error.message === "account_in_use") {
        if (await confirm(t("finance.accounts.confirmDeactivate", { name: a.name }), { confirmLabel: t("finance.accounts.deactivate") })) {
          update.mutate({ id: a.id, body: { is_active: false } });
        }
      } else setActionError(error);
    }
  };

  return (
    <>
      <div className="flex justify-end">
        {canManage && (
          <Button size="sm" className="gap-1.5" onClick={() => openDialog(null)}>
            <Plus className="h-4 w-4" />
            {t("finance.accounts.add")}
          </Button>
        )}
      </div>
      <ErrorAlert error={accounts.error ?? actionError ?? update.error} />
      {accounts.data && items.length === 0 && <p className="text-sm text-muted-foreground">{t("finance.accounts.empty")}</p>}
      {ACCOUNT_TYPES.map((type) => {
        const rows = items.filter((a) => a.type === type);
        if (!rows.length) return null;
        return (
          <Card key={type} data-testid={`accounts-${type}`}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t(`finance.accountType.${type}`)}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-28">{t("finance.accounts.code")}</TableHead>
                    <TableHead>{t("finance.accounts.name")}</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((a) => (
                    <TableRow key={a.id} data-testid={`account-${a.code}`}>
                      <TableCell className="tabular-nums">{a.code}</TableCell>
                      <TableCell>
                        {a.name}
                        {!a.is_active && (
                          <Badge variant="secondary" className="ml-2">
                            {t("finance.accounts.inactive")}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {canManage && (
                          <>
                            <Button variant="ghost" size="sm" aria-label={`${t("common.edit")} ${a.code}`} onClick={() => openDialog(a)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              aria-label={`${t("common.delete")} ${a.code}`}
                              onClick={() => onDelete(a)}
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
        );
      })}
      {items.length > 0 && <AccountMapping tenantId={tenantId} accounts={items} canEdit={canManage} />}
      <AccountDialog tenantId={tenantId} accounts={items} account={editing} open={open} onOpenChange={setOpen} />
    </>
  );
};

export const AccountsPage: React.FC = () => {
  const { t } = useI18n();
  return (
    <FinanceGate permission="finance.accounts.read" title={t("finance.nav.accounts")} description={t("finance.links.accounts")}>
      <Accounts />
    </FinanceGate>
  );
};

export default AccountsPage;
