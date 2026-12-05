import React from "react";
import { Controller } from "react-hook-form";
import { Lock, Mail, Loader2, ArrowRight, Wallet } from "lucide-react";
import { CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";
import type { useAuthPage } from "../hooks/use-auth-page";
import { AuthMessages } from "./auth-messages";

interface LoginFormProps {
  page: ReturnType<typeof useAuthPage>;
}

export const LoginForm: React.FC<LoginFormProps> = ({ page }) => {
  const { t } = useI18n();
  const { loginForm: form } = page;

  return (
    <>
      <CardHeader className="text-center space-y-1.5 pb-4">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border bg-muted mb-2">
          <Wallet className="h-5 w-5 text-foreground" />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">Spend</CardTitle>
        <CardDescription className="text-xs">{t("auth.loginDescription")}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <AuthMessages errorMsg={page.errorMsg} successMsg={page.successMsg} />

        <form id="login-form" onSubmit={page.submitLogin} className="space-y-3">
          <FieldGroup className="gap-3">
            <Controller
              name="email"
              control={form.control}
              render={({ field }) => (
                <Field className="gap-1">
                  <Label htmlFor="login-email" className="text-xs font-medium text-muted-foreground gap-1.5">
                    <Mail className="h-3.5 w-3.5" /> {t("auth.email")}
                  </Label>
                  <Input
                    {...field}
                    id="login-email"
                    type="email"
                    placeholder={t("auth.emailPlaceholder")}
                    autoComplete="email"
                  />
                </Field>
              )}
            />

            <Controller
              name="password"
              control={form.control}
              render={({ field }) => (
                <Field className="gap-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password" className="text-xs font-medium text-muted-foreground gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> {t("auth.passwordLabel")}
                    </Label>
                    <Button
                      type="button"
                      variant="link"
                      data-testid="forgot-password-link"
                      onClick={page.goForgot}
                      className="h-auto p-0 text-xs font-medium"
                    >
                      {t("auth.forgotPassword")}
                    </Button>
                  </div>
                  <Input
                    {...field}
                    id="login-password"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </Field>
              )}
            />
          </FieldGroup>

          <Button type="submit" className="w-full gap-2 mt-2" disabled={page.isLoading}>
            {page.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            {t("auth.signInButton")}
          </Button>
        </form>

        <Button type="button" variant="link" className="w-full text-xs" onClick={page.goInvite}>
          {t("auth.invite.haveCode")}
        </Button>
      </CardContent>
    </>
  );
};
