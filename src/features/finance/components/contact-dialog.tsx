import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import { useCreateContact, useUpdateContact } from "../query/queries";
import { CONTACT_KINDS, type Contact, type ContactKind } from "../types";
import { ErrorAlert, LabeledInput, LabeledSelect } from "./fields";

interface Props {
  tenantId: string;
  /** The contact to edit; null creates one. */
  contact: Contact | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The tax number without the dots, dashes and spaces people type (the service normalises too). */
const digits = (v: string) => v.replace(/[.\-\s]/g, "");

const Form: React.FC<Omit<Props, "open">> = ({ tenantId, contact, onOpenChange }) => {
  const { t } = useI18n();
  const create = useCreateContact(tenantId);
  const update = useUpdateContact(tenantId);
  const [kind, setKind] = useState<ContactKind>(contact?.kind ?? "CUSTOMER");
  const [name, setName] = useState(contact?.name ?? "");
  const [npwp, setNpwp] = useState(contact?.npwp ?? "");
  const [nik, setNik] = useState(contact?.nik ?? "");
  const [address, setAddress] = useState(contact?.address ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [active, setActive] = useState(contact?.is_active ?? true);
  const mutation = contact ? update : create;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const orNull = (v: string) => v.trim() || null;
    const body = {
      kind,
      name: name.trim(),
      npwp: orNull(digits(npwp)),
      nik: orNull(digits(nik)),
      address: orNull(address),
      email: orNull(email),
      is_active: active,
    };
    const done = { onSuccess: () => onOpenChange(false) };
    if (contact) update.mutate({ id: contact.id, body }, done);
    else create.mutate(body, done);
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <LabeledSelect
        label={t("finance.contacts.kind")}
        value={kind}
        onChange={(v) => setKind(v as ContactKind)}
        options={CONTACT_KINDS.map((k) => ({ value: k, label: t(`finance.contacts.kind_${k}`) }))}
      />
      <LabeledInput id="contact-name" label={t("finance.contacts.name")} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledInput id="contact-npwp" label={t("finance.contacts.npwp")} value={npwp} onChange={(e) => setNpwp(e.target.value)} />
        <LabeledInput id="contact-nik" label={t("finance.contacts.nik")} value={nik} onChange={(e) => setNik(e.target.value)} />
      </div>
      {((digits(npwp) && ![15, 16].includes(digits(npwp).length)) || (digits(nik) && digits(nik).length !== 16)) && (
        <p data-testid="contact-tax-hint" className="text-xs text-muted-foreground">
          {t("finance.contacts.taxHint")}
        </p>
      )}
      <LabeledInput id="contact-email" type="email" label={t("finance.contacts.email")} value={email} onChange={(e) => setEmail(e.target.value)} />
      <LabeledInput id="contact-address" label={t("finance.contacts.address")} value={address} onChange={(e) => setAddress(e.target.value)} />
      <Label className="flex items-center gap-2 text-sm">
        <Checkbox id="contact-active" checked={active} onCheckedChange={(v) => setActive(!!v)} />
        {t("finance.contacts.active")}
      </Label>
      <ErrorAlert error={mutation.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={mutation.isPending || !name.trim()} className="gap-1.5">
          {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
};

export const ContactDialog: React.FC<Props> = ({ open, ...props }) => {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{props.contact ? t("finance.contacts.editTitle") : t("finance.contacts.createTitle")}</DialogTitle>
          <DialogDescription>{t("finance.contacts.dialogDesc")}</DialogDescription>
        </DialogHeader>
        {open && <Form key={props.contact?.id ?? "new"} {...props} />}
      </DialogContent>
    </Dialog>
  );
};
