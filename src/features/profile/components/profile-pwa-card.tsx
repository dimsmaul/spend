import React from "react";
import { Smartphone, Download, Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

interface ProfilePwaCardProps {
  isStandalone: boolean;
  isInstallable: boolean;
  onInstall: () => void;
}

export const ProfilePwaCard: React.FC<ProfilePwaCardProps> = ({ isStandalone, isInstallable, onInstall }) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Smartphone className="h-4 w-4" /> {t("profile.pwaTitle")}
        </CardTitle>
        <CardDescription>{isStandalone ? t("profile.pwaStandalone") : t("profile.pwaInstallDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        {isStandalone ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check className="h-4 w-4 text-primary" />
            <span>{t("profile.pwaInstalled")}</span>
          </div>
        ) : isInstallable ? (
          <Button onClick={onInstall} variant="default" className="gap-2">
            <Download className="h-4 w-4" /> {t("profile.pwaInstall")}
          </Button>
        ) : (
          <div className="text-xs text-muted-foreground">{t("profile.pwaHint")}</div>
        )}
      </CardContent>
    </Card>
  );
};
