import React from "react";
import { Shield, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";

interface ProfileSecurityCardProps {
  pinEnabled: boolean;
  onOpenPin: () => void;
}

export const ProfileSecurityCard: React.FC<ProfileSecurityCardProps> = ({ pinEnabled, onOpenPin }) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Shield className="h-4 w-4" /> {t("profile.securityTitle")}
        </CardTitle>
        <CardDescription>{t("profile.securityDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{t("profile.pinLock")}</span>
            <Badge variant={pinEnabled ? "default" : "secondary"} className="text-[10px]">
              {pinEnabled ? t("profile.pinOn") : t("profile.pinOff")}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {pinEnabled ? t("profile.pinSet") : t("profile.pinUnset")}
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={onOpenPin} className="gap-1.5">
          <Lock className="h-4 w-4" /> {pinEnabled ? t("profile.changePin") : t("profile.setPin")}
        </Button>
      </CardContent>
    </Card>
  );
};
