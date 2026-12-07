import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, MailOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { useAuthPage } from "../hooks/use-auth-page";
import { AuthMessages } from "./auth-messages";

/** Email + the code from the invitation email + a new password. */
export const AcceptInviteForm: React.FC<{ page: ReturnType<typeof useAuthPage> }> = ({ page }) => {
  const { t } = useI18n();
  const [email, setEmail] = useState(page.initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  return (
    <>
      <CardHeader className="text-center space-y-1.5 pb-4">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border bg-muted mb-2">
          <MailOpen className="h-5 w-5 text-foreground" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">{t("auth.invite.title")}</CardTitle>
        <CardDescription className="text-xs">{t("auth.invite.description")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <AuthMessages errorMsg={page.errorMsg} successMsg={page.successMsg} />

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void page.submitInvite(email, code, password);
          }}
        >
          <FieldGroup className="gap-3">
            <Field className="gap-1">
              <FieldLabel htmlFor="invite-email" className="text-xs font-medium text-muted-foreground">{t("auth.email")}</FieldLabel>
              <Input
                id="invite-email"
                type="email"
                autoComplete="email"
                placeholder={t("auth.emailPlaceholder")}
                value={email}
                disabled={page.inviteVerified}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field className="gap-1">
              <FieldLabel htmlFor="invite-code" className="text-xs font-medium text-muted-foreground">{t("auth.invite.code")}</FieldLabel>
              <Input
                id="invite-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                disabled={page.inviteVerified}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
            <Field className="gap-1">
              <FieldLabel htmlFor="invite-password" className="text-xs font-medium text-muted-foreground">{t("auth.invite.newPassword")}</FieldLabel>
              <Input
                id="invite-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <FieldDescription className="text-xs">{t("auth.invite.passwordHint")}</FieldDescription>
            </Field>
          </FieldGroup>

          <Button type="submit" className="w-full gap-2 mt-2" disabled={page.isLoading}>
            {page.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {t("auth.invite.submit")}
          </Button>
        </form>

        <Button type="button" variant="ghost" className="w-full gap-2" onClick={page.backToLoginFromInvite}>
          <ArrowLeft className="h-4 w-4" /> {t("auth.backToLogin")}
        </Button>
      </CardContent>
    </>
  );
};
