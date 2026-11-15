import React from "react";
import { Controller } from "react-hook-form";
import { ShieldCheck, User, Mail, Lock, Loader2, ArrowRight, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";
import type { useSetupPage } from "../hooks/use-setup-page";

interface SetupFormProps {
  page: ReturnType<typeof useSetupPage>;
}

export const SetupForm: React.FC<SetupFormProps> = ({ page }) => {
  const { t } = useI18n();
  const { form } = page;

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-lg shadow-sm border-primary/20">
        <CardHeader className="text-center space-y-1.5 pb-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 mb-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">{t("setup.title")}</CardTitle>
          <CardDescription className="text-xs">{t("setup.description")}</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Alert className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border-amber-500/20 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-medium">{t("setup.bootstrapTitle")}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t("setup.bootstrapDescription")}</p>
            </div>
          </Alert>

          {page.errorMsg && (
            <Alert
              variant="destructive"
              data-testid="setup-error-alert"
              className="p-3 text-xs rounded-md bg-destructive/10 border-destructive/20"
            >
              {page.errorMsg}
            </Alert>
          )}

          <form id="setup-form" onSubmit={page.submit} className="space-y-3.5">
            <FieldGroup className="gap-3.5">
              <Controller
                name="name"
                control={form.control}
                render={({ field }) => (
                  <Field className="gap-1">
                    <Label htmlFor="setup-name" className="text-xs font-medium text-muted-foreground gap-1.5">
                      <User className="h-3.5 w-3.5" /> {t("setup.nameLabel")}
                    </Label>
                    <Input {...field} id="setup-name" placeholder={t("setup.namePlaceholder")} />
                  </Field>
                )}
              />

              <Controller
                name="email"
                control={form.control}
                render={({ field }) => (
                  <Field className="gap-1">
                    <Label htmlFor="setup-email" className="text-xs font-medium text-muted-foreground gap-1.5">
                      <Mail className="h-3.5 w-3.5" /> {t("setup.emailLabel")}
                    </Label>
                    <Input {...field} id="setup-email" type="email" placeholder={t("setup.emailPlaceholder")} />
                  </Field>
                )}
              />

              <Controller
                name="password"
                control={form.control}
                render={({ field }) => (
                  <Field className="gap-1">
                    <Label htmlFor="setup-password" className="text-xs font-medium text-muted-foreground gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> {t("setup.passwordLabel")}
                    </Label>
                    <Input {...field} id="setup-password" type="password" placeholder={t("setup.passwordPlaceholder")} />
                  </Field>
                )}
              />

              <Controller
                name="confirmPassword"
                control={form.control}
                render={({ field }) => (
                  <Field className="gap-1">
                    <Label htmlFor="setup-confirm" className="text-xs font-medium text-muted-foreground gap-1.5">
                      <Lock className="h-3.5 w-3.5" /> {t("setup.confirmLabel")}
                    </Label>
                    <Input {...field} id="setup-confirm" type="password" placeholder={t("setup.confirmPlaceholder")} />
                  </Field>
                )}
              />
            </FieldGroup>

            <Button type="submit" className="w-full gap-2 mt-4" disabled={page.isLoading}>
              {page.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {t("setup.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
