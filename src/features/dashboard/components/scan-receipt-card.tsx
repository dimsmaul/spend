import React from "react";
import { Link } from "react-router-dom";
import { Camera } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

export const ScanReceiptCard: React.FC = () => {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Camera className="h-4 w-4 text-muted-foreground" /> {t("dashboard.scanTitle")}
        </CardTitle>
        <CardDescription>{t("dashboard.scanDesc")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Link to="/transactions?action=scan">
          <Button variant="outline" size="sm" className="gap-2">
            <Camera className="h-4 w-4" /> {t("dashboard.scanBtn")}
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
};
