import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useI18n } from "@/i18n";
import type { useEditUserForm } from "../hooks/use-edit-user-form";

interface EditUserDialogProps {
  state: ReturnType<typeof useEditUserForm>;
}

const OPTION_CARD = (selected: boolean) =>
  `flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-all ${
    selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:bg-secondary/40"
  }`;

export const EditUserDialog: React.FC<EditUserDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit, editing } = state;
  const isInvited = editing?.status === "invited";

  const roles = [
    { value: "member", testId: "edit-role-member", label: t("members.roleMember") },
    { value: "admin", testId: "edit-role-admin", label: t("members.roleAdmin") },
  ];
  const statuses = [
    { value: "active", testId: "edit-status-active", label: t("members.badgeActive") },
    { value: "disabled", testId: "edit-status-disabled", label: t("members.badgeDisabled") },
  ];

  return (
    <Dialog open={!!editing} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("members.editTitle")}</DialogTitle>
        </DialogHeader>
        <form id="edit-user-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3.5">
            <Controller
              name="email"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-user-email">{t("members.editEmail")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-user-email"
                    type="email"
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                    data-testid="edit-user-email-input"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="edit-user-name">{t("members.editName")}</FieldLabel>
                  <Input
                    {...field}
                    id="edit-user-name"
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                    data-testid="edit-user-name-input"
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            <Controller
              name="role"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel>{t("members.inviteRoleLabel")}</FieldLabel>
                  <RadioGroup
                    value={field.value}
                    onValueChange={(val) => field.onChange(val)}
                    className="grid grid-cols-2 gap-2"
                  >
                    {roles.map((r) => (
                      <Label key={r.value} className={OPTION_CARD(field.value === r.value)}>
                        <RadioGroupItem value={r.value} data-testid={r.testId} className="sr-only" />
                        {r.label}
                      </Label>
                    ))}
                  </RadioGroup>
                </Field>
              )}
            />

            <Controller
              name="status"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel>{t("members.colAccess")}</FieldLabel>
                  {isInvited ? (
                    <p data-testid="edit-status-invited-readonly" className="text-xs text-muted-foreground">
                      {t("members.badgeInvited")} — {t("members.editInvitedHint")}
                    </p>
                  ) : (
                    <RadioGroup
                      value={field.value}
                      onValueChange={(val) => field.onChange(val)}
                      className="grid grid-cols-2 gap-2"
                    >
                      {statuses.map((s) => (
                        <Label key={s.value} className={OPTION_CARD(field.value === s.value)}>
                          <RadioGroupItem value={s.value} data-testid={s.testId} className="sr-only" />
                          {s.label}
                        </Label>
                      ))}
                    </RadioGroup>
                  )}
                </Field>
              )}
            />

            {state.error && (
              <Alert variant="destructive" data-testid="edit-user-error" className="p-2.5 text-xs">
                {state.error}
              </Alert>
            )}
          </FieldGroup>

          <DialogFooter className="mt-3">
            <Button type="button" variant="ghost" onClick={state.close}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("members.editSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
