import React from "react";
import { AlertCircle } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFinanceErrorText } from "../hooks/use-finance";
import type { Account } from "../types";
import { accountOptions } from "./helpers";

/** A labelled input (dates use type="date": the browser's own picker). */
export const LabeledInput: React.FC<React.ComponentProps<typeof Input> & { label: string }> = ({
  label,
  id,
  ...props
}) => (
  <Field>
    <FieldLabel htmlFor={id} className="text-xs font-medium text-muted-foreground">
      {label}
    </FieldLabel>
    <Input id={id} {...props} />
  </Field>
);

/** A labelled select over plain `{value, label}` options. */
export const LabeledSelect: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  disabled?: boolean;
  placeholder?: string;
}> = ({ label, value, onChange, options, className, disabled, placeholder }) => (
  <Field className={className}>
    <FieldLabel className="text-xs font-medium text-muted-foreground">{label}</FieldLabel>
    <Select value={value || null} onValueChange={(v) => onChange(v ?? "")} disabled={disabled}>
      <SelectTrigger aria-label={label}>
        <SelectValue placeholder={placeholder ?? label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </Field>
);

export const AccountSelect: React.FC<{
  label: string;
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  disabled?: boolean;
}> = ({ accounts, value, ...rest }) => (
  <LabeledSelect {...rest} value={value} options={accountOptions(accounts, value)} />
);

export const ErrorAlert: React.FC<{ error: unknown }> = ({ error }) => {
  const errorText = useFinanceErrorText();
  if (!error) return null;
  return (
    <Alert variant="destructive" role="alert" className="border-destructive/20 bg-destructive/10 p-2.5 text-xs">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{errorText(error)}</span>
    </Alert>
  );
};
