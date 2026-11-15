import React from "react";
import { Users, CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/i18n";

interface MembersStatsProps {
  totalCount: number;
  activeCount: number;
  invitedCount: number;
}

export const MembersStats: React.FC<MembersStatsProps> = ({ totalCount, activeCount, invitedCount }) => {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t("members.statTotal")}</p>
            <p data-testid="stat-total-members" className="text-2xl font-bold mt-1">
              {totalCount}
            </p>
          </div>
          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t("members.statActive")}</p>
            <p data-testid="stat-active-members" className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
              {activeCount}
            </p>
          </div>
          <div className="h-10 w-10 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{t("members.statPending")}</p>
            <p data-testid="stat-invited-members" className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
              {invitedCount}
            </p>
          </div>
          <div className="h-10 w-10 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Clock className="h-5 w-5" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
