import React, { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/useI18n";
import type { TenantProfile } from "../types";

interface Props {
  idPrefix: string;
  initial?: TenantProfile;
  /** Read-only: no save button. */
  disabled?: boolean;
  pending?: boolean;
  error?: string | null;
  submitLabel: string;
  onSubmit: (values: TenantProfile) => void;
  onCancel?: () => void;
}

const orNull = (v: string) => v.trim() || null;

/** Company profile fields, shared by the create dialog and the General tab. */
export const TenantProfileForm: React.FC<Props> = ({
  idPrefix,
  initial,
  disabled,
  pending,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}) => {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? "");
  const [legalName, setLegalName] = useState(initial?.legal_name ?? "");
  const [npwp, setNpwp] = useState(initial?.npwp ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [isPkp, setIsPkp] = useState(!!initial?.is_pkp);
  const [touched, setTouched] = useState(false);
  const nameMissing = touched && !name.trim();

  const field = (id: string, label: string, value: string, set: (v: string) => void, extra = {}) => (
    <Field>
      <FieldLabel htmlFor={`${idPrefix}-${id}`} className="text-xs font-medium text-muted-foreground">
        {label}
      </FieldLabel>
      <Input
        id={`${idPrefix}-${id}`}
        value={value}
        onChange={(e) => set(e.target.value)}
        disabled={disabled || pending}
        {...extra}
      />
    </Field>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!name.trim()) return;
        onSubmit({
          name: name.trim(),
          legal_name: orNull(legalName),
          npwp: orNull(npwp),
          address: orNull(address),
          is_pkp: isPkp,
        });
      }}
    >
      <FieldGroup className="gap-4">
        {field("name", t("tenant.fieldName"), name, setName, { "aria-invalid": nameMissing })}
        {nameMissing && <p className="text-xs text-destructive">{t("tenant.nameRequired")}</p>}
        {field("legal", t("tenant.fieldLegalName"), legalName, setLegalName)}
        {field("npwp", t("tenant.fieldNpwp"), npwp, setNpwp, { inputMode: "numeric" })}
        {field("address", t("tenant.fieldAddress"), address, setAddress)}
        <Label className="flex items-center gap-2 text-sm">
          <Checkbox
            id={`${idPrefix}-pkp`}
            checked={isPkp}
            onCheckedChange={(v) => setIsPkp(!!v)}
            disabled={disabled || pending}
          />
          {t("tenant.fieldPkp")}
        </Label>
      </FieldGroup>

      {error && (
        <Alert variant="destructive" role="alert" className="border-destructive/20 bg-destructive/10 p-2.5 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Alert>
      )}

      {(!disabled || onCancel) && (
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
              {t("common.cancel")}
            </Button>
          )}
          {!disabled && (
            <Button type="submit" size="sm" disabled={pending} className="gap-1.5">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitLabel}
            </Button>
          )}
        </div>
      )}
    </form>
  );
};
