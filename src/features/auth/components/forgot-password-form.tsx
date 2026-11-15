import React from "react";
import { Controller } from "react-hook-form";
import { Mail, Loader2, ArrowRight, ArrowLeft, KeyRound } from "lucide-react";
import { CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";
import type { useAuthPage } from "../hooks/use-auth-page";
import { AuthMessages } from "./auth-messages";

interface ForgotPasswordFormProps {
  page: ReturnType<typeof useAuthPage>;
}

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({ page }) => {
  const { t } = useI18n();
  const { forgotForm: form } = page;

  return (
    <>
      <CardHeader className="text-center space-y-1.5 pb-4">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border bg-muted mb-2">
          <KeyRound className="h-5 w-5 text-foreground" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">{t("auth.resetTitle")}</CardTitle>
        <CardDescription className="text-xs">{t("auth.resetDescription")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <AuthMessages errorMsg={page.errorMsg} successMsg={page.successMsg} />

        <form id="forgot-password-form" onSubmit={page.submitForgot} className="space-y-3">
          <FieldGroup className="gap-3">
            <Controller
              name="email"
              control={form.control}
              render={({ field }) => (
                <Field className="gap-1">
                  <Label htmlFor="forgot-email" className="text-xs font-medium text-muted-foreground gap-1.5">
                    <Mail className="h-3.5 w-3.5" /> {t("auth.email")}
                  </Label>
                  <Input
                    {...field}
                    id="forgot-email"
                    type="email"
                    data-testid="reset-email-input"
                    placeholder={t("auth.emailPlaceholder")}
                    autoComplete="email"
                  />
                </Field>
              )}
            />
          </FieldGroup>

          <Button type="submit" data-testid="submit-reset-email" className="w-full gap-2 mt-2" disabled={page.isLoading}>
            {page.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {t("auth.sendResetLink")}
          </Button>

          <Button
            type="button"
            variant="ghost"
            data-testid="back-to-login"
            className="w-full gap-2 mt-1 text-xs"
            onClick={page.backToLoginFromForgot}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("auth.backToLoginShort")}
          </Button>
        </form>
      </CardContent>
    </>
  );
};
