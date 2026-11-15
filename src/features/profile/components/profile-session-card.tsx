import React from "react";
import { User, LogOut, LogIn } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

interface ProfileSessionCardProps {
  email: string | null;
  isLoggedIn: boolean;
  onSignOut: () => void;
  onLogin: () => void;
}

export const ProfileSessionCard: React.FC<ProfileSessionCardProps> = ({ email, isLoggedIn, onSignOut, onLogin }) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <User className="h-4 w-4" /> {t("profile.sessionTitle")}
        </CardTitle>
        <CardDescription>
          {isLoggedIn ? t("profile.loggedInAs", { email: email ?? "" }) : t("profile.guestMode")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoggedIn ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onSignOut}
            className="gap-2 text-destructive border-destructive/20 hover:bg-destructive/10"
          >
            <LogOut className="h-4 w-4" /> {t("profile.logout")}
          </Button>
        ) : (
          <Button variant="default" size="sm" onClick={onLogin} className="gap-2">
            <LogIn className="h-4 w-4" /> {t("profile.loginOrSignup")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
