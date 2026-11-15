import React from "react";
import { Alert } from "@/components/ui/alert";

interface AuthMessagesProps {
  errorMsg: string | null;
  successMsg: string | null;
}

export const AuthMessages: React.FC<AuthMessagesProps> = ({ errorMsg, successMsg }) => (
  <>
    {errorMsg && (
      <Alert
        variant="destructive"
        data-testid="auth-error-alert"
        className="p-3 text-xs rounded-md bg-destructive/10 border-destructive/20"
      >
        {errorMsg}
      </Alert>
    )}

    {successMsg && (
      <Alert
        data-testid="auth-success-alert"
        className="p-3 text-xs rounded-md bg-secondary text-secondary-foreground"
      >
        {successMsg}
      </Alert>
    )}
  </>
);
