import React from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useAuthPage } from "../hooks/use-auth-page";
import { LoginForm } from "../components/login-form";
import { ForgotPasswordForm } from "../components/forgot-password-form";
import { ResetPasswordForm } from "../components/reset-password-form";
import { AcceptInviteForm } from "../components/accept-invite-form";

interface AuthPageProps {
  mode?: "login" | "forgot" | "reset" | "invite";
}

export const AuthPage: React.FC<AuthPageProps> = ({ mode }) => {
  const page = useAuthPage(mode);

  // Defensive redirect for public registration paths, auth bootstrap and already signed-in users
  if (page.gate.type === "redirect") {
    return <Navigate to={page.gate.to} replace state={page.gate.state} />;
  }

  if (page.gate.type === "loading") {
    return (
      <div data-testid="auth-loading" className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-sm">
        {page.view === "login" && <LoginForm page={page} />}
        {page.view === "forgot_password" && <ForgotPasswordForm page={page} />}
        {page.view === "reset_password" && <ResetPasswordForm page={page} />}
        {page.view === "accept_invite" && <AcceptInviteForm page={page} />}
      </Card>
    </div>
  );
};
