import React from "react";
import { User } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n";

interface ProfileInfoCardProps {
  name: string;
  onNameChange: (value: string) => void;
  email: string;
}

export const ProfileInfoCard: React.FC<ProfileInfoCardProps> = ({ name, onNameChange, email }) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <User className="h-4 w-4" /> {t("profile.userInfo")}
        </CardTitle>
        <CardDescription>{t("profile.userInfoDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-muted-foreground">{t("profile.displayName")}</Label>
            <Input value={name} onChange={(e) => onNameChange(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-muted-foreground">{t("profile.registeredEmail")}</Label>
            <Input value={email} disabled className="bg-muted text-muted-foreground" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
