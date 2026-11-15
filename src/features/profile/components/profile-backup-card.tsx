import React from "react";
import { Database, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

interface ProfileBackupCardProps {
  onExportJson: () => void;
  onExportCsv: () => void;
}

export const ProfileBackupCard: React.FC<ProfileBackupCardProps> = ({ onExportJson, onExportCsv }) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Database className="h-4 w-4" /> {t("profile.backupTitle")}
        </CardTitle>
        <CardDescription>{t("profile.backupDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row gap-3">
        <Button onClick={onExportJson} variant="outline" className="gap-2">
          <Download className="h-4 w-4" /> {t("profile.downloadJson")}
        </Button>
        <Button onClick={onExportCsv} variant="outline" className="gap-2">
          <Download className="h-4 w-4" /> {t("profile.exportCsv")}
        </Button>
      </CardContent>
    </Card>
  );
};
