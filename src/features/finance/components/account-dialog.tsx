import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import { useCreateAccount, useUpdateAccount } from "../query/queries";
import { ACCOUNT_TYPES, type Account, type AccountType } from "../types";
import { ErrorAlert, LabeledInput, LabeledSelect } from "./fields";
import { accountOptions } from "./helpers";

const NONE = "none";

interface Props {
  tenantId: string;
  accounts: Account[];
  /** The account to edit; null creates one. */
  account: Account | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const Form: React.FC<Omit<Props, "open">> = ({ tenantId, accounts, account, onOpenChange }) => {
  const { t } = useI18n();
  const create = useCreateAccount(tenantId);
  const update = useUpdateAccount(tenantId);
  const [code, setCode] = useState(account?.code ?? "");
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "ASSET");
  const [parent, setParent] = useState(account?.parent_id ?? NONE);
  const [active, setActive] = useState(account?.is_active ?? true);
  const mutation = account ? update : create;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = { code: code.trim(), name: name.trim(), type, parent_id: parent === NONE ? null : parent, is_active: active };
    const done = { onSuccess: () => onOpenChange(false) };
    if (account) update.mutate({ id: account.id, body }, done);
    else create.mutate(body, done);
  };

  const parents = [
    { value: NONE, label: t("finance.accounts.noParent") },
    ...accountOptions(accounts.filter((a) => a.id !== account?.id), parent),
  ];

  return (
    <form className="space-y-4" onSubmit={submit}>
      <LabeledInput id="account-code" label={t("finance.accounts.code")} value={code} onChange={(e) => setCode(e.target.value)} />
      <LabeledInput id="account-name" label={t("finance.accounts.name")} value={name} onChange={(e) => setName(e.target.value)} />
      <LabeledSelect
        label={t("finance.accounts.type")}
        value={type}
        onChange={(v) => setType(v as AccountType)}
        options={ACCOUNT_TYPES.map((x) => ({ value: x, label: t(`finance.accountType.${x}`) }))}
      />
      <LabeledSelect label={t("finance.accounts.parent")} value={parent} onChange={setParent} options={parents} />
      <Label className="flex items-center gap-2 text-sm">
        <Checkbox id="account-active" checked={active} onCheckedChange={(v) => setActive(!!v)} />
        {t("finance.accounts.active")}
      </Label>
      <ErrorAlert error={mutation.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={mutation.isPending || !code.trim() || !name.trim()} className="gap-1.5">
          {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
};

export const AccountDialog: React.FC<Props> = ({ open, ...props }) => {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.account ? t("finance.accounts.editTitle") : t("finance.accounts.createTitle")}</DialogTitle>
          <DialogDescription>{t("finance.accounts.dialogDesc")}</DialogDescription>
        </DialogHeader>
        {/* remounted per account so the fields start from it */}
        <Form key={props.account?.id ?? "new"} {...props} />
      </DialogContent>
    </Dialog>
  );
};
