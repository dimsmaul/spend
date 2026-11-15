import React from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useAuthCallback } from "../hooks/use-auth-callback";

export const AuthCallbackPage: React.FC = () => {
  const { t } = useI18n();
  const { errorMessage, backToLogin } = useAuthCallback();

  if (errorMessage) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight">{t("auth.callback.failedTitle")}</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">{errorMessage}</p>
        <Button variant="default" size="sm" className="mt-4" onClick={backToLogin}>
          {t("auth.backToLoginShort")}
        </Button>
      </div>
    );
  }

  return (
    <div
      data-testid="auth-callback-loading"
      className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center"
    >
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{t("auth.callback.verifying")}</p>
    </div>
  );
};
