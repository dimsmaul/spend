import React from "react";
import { Users, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";

interface ProfileMembersCardProps {
  totalMembers: number;
  activeMembers: number;
  invitedMembers: number;
  onOpenMembers: () => void;
  onInvite: () => void;
}

export const ProfileMembersCard: React.FC<ProfileMembersCardProps> = ({
  totalMembers,
  activeMembers,
  invitedMembers,
  onOpenMembers,
  onInvite,
}) => {
  const { t } = useI18n();

  return (
    <Card data-testid="members-management-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4" /> {t("profile.membersTitle")}
            </CardTitle>
            <CardDescription>{t("profile.membersDesc")}</CardDescription>
          </div>
          <Badge variant="outline" className="text-xs">
            {t("profile.usersBadge", { count: totalMembers })}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded-lg border bg-muted/30">
            <span className="text-muted-foreground block">{t("profile.statTotal")}</span>
            <span data-testid="profile-stat-total" className="text-base font-bold">{totalMembers}</span>
          </div>
          <div className="p-2.5 rounded-lg border bg-emerald-500/5 border-emerald-500/20">
            <span className="text-emerald-700 dark:text-emerald-400 block font-medium">{t("profile.statActive")}</span>
            <span data-testid="profile-stat-active" className="text-base font-bold text-emerald-700 dark:text-emerald-400">{activeMembers}</span>
          </div>
          <div className="p-2.5 rounded-lg border bg-amber-500/5 border-amber-500/20 col-span-2 sm:col-span-1">
            <span className="text-amber-700 dark:text-amber-400 block font-medium">{t("profile.statInvited")}</span>
            <span data-testid="profile-stat-invited" className="text-base font-bold text-amber-700 dark:text-amber-400">{invitedMembers}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="default" size="sm" onClick={onOpenMembers} className="gap-1.5">
            <Users className="h-4 w-4" /> {t("profile.openMembers")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            data-testid="profile-invite-user-button"
            onClick={onInvite}
            className="gap-1.5"
          >
            <UserPlus className="h-4 w-4" /> {t("profile.inviteUser")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
