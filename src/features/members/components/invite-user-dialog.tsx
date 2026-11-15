import React from "react";
import { Controller } from "react-hook-form";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2, Mail, Shield, User as UserIcon, CheckCircle2, AlertCircle } from "lucide-react";
import type { AuthorizedUser, UserRole } from "@/types";
import { useI18n } from "@/i18n";
import { useInviteUserForm } from "../hooks/use-invite-user-form";

interface InviteUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (user?: AuthorizedUser) => void;
}

const ROLE_CARD = (selected: boolean) =>
  `flex flex-col items-start gap-1 p-2.5 rounded-lg border text-left transition-all ${
    selected
      ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
      : "border-border bg-card text-muted-foreground hover:bg-secondary/40"
  }`;

export const InviteUserDialog: React.FC<InviteUserDialogProps> = ({ open, onOpenChange, onSuccess }) => {
  const { t } = useI18n();
  const state = useInviteUserForm({ onOpenChange, onSuccess });
  const { form, isLoading } = state;

  const roles: Array<{ value: UserRole; testId: string; icon: React.ReactNode; label: string; desc: string }> = [
    {
      value: "member",
      testId: "role-member-button",
      icon: <UserIcon className="h-3.5 w-3.5" />,
      label: t("members.roleMember"),
      desc: t("members.roleMemberDesc"),
    },
    {
      value: "admin",
      testId: "role-admin-button",
      icon: <Shield className="h-3.5 w-3.5" />,
      label: t("members.roleAdmin"),
      desc: t("members.roleAdminDesc"),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={state.handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" />
            {t("members.inviteTitle")}
          </DialogTitle>
          <DialogDescription>{t("members.inviteDesc")}</DialogDescription>
        </DialogHeader>

        {state.successFeedback ? (
          <Alert
            data-testid="invite-success-feedback"
            className="border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>{state.successFeedback}</span>
          </Alert>
        ) : (
          <form
            id="invite-user-form"
            onSubmit={form.handleSubmit(state.onSubmit, state.onInvalid)}
            className="space-y-4"
          >
            <FieldGroup className="gap-4">
              {/* Email Input */}
              <Controller
                name="email"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="invite-email" className="text-xs font-medium text-muted-foreground">
                      {t("members.inviteEmailLabel")}
                    </FieldLabel>
                    <div className="relative">
                      <Input
                        {...field}
                        id="invite-email"
                        type="email"
                        data-testid="invite-email-input"
                        placeholder={t("members.invitePlaceholder")}
                        onChange={(e) => {
                          field.onChange(e);
                          state.clearError();
                        }}
                        disabled={isLoading}
                        autoComplete="email"
                        className="pr-10"
                      />
                      <Mail className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                    </div>
                  </Field>
                )}
              />

              {/* Role Selection */}
              <Controller
                name="role"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel className="text-xs font-medium text-muted-foreground">
                      {t("members.inviteRoleLabel")}
                    </FieldLabel>
                    <RadioGroup
                      value={field.value}
                      onValueChange={(val) => field.onChange(val)}
                      disabled={isLoading}
                      className="grid grid-cols-2 gap-2"
                    >
                      {roles.map((r) => (
                        <Label key={r.value} className={ROLE_CARD(field.value === r.value)}>
                          <RadioGroupItem value={r.value} data-testid={r.testId} className="sr-only" />
                          <div className="flex items-center gap-1.5 font-medium text-xs text-foreground">
                            {r.icon}
                            {r.label}
                          </div>
                          <span className="text-[11px] text-muted-foreground leading-snug">{r.desc}</span>
                        </Label>
                      ))}
                    </RadioGroup>
                  </Field>
                )}
              />

              {/* Error Message */}
              {state.errorMessage && (
                <Alert
                  variant="destructive"
                  data-testid="invite-error-message"
                  className="border-destructive/20 bg-destructive/10 p-2.5 text-xs"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{state.errorMessage}</span>
                </Alert>
              )}
            </FieldGroup>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => state.handleClose(false)}
                disabled={isLoading}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                data-testid="submit-invite-button"
                disabled={!state.isEmailValid || isLoading}
                className="gap-1.5"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t("members.sending")}</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>{t("members.sendInvite")}</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
