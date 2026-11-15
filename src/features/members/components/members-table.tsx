import React from "react";
import { Users, Shield, User as UserIcon, Clock, CheckCircle2, XCircle, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuthorizedUser } from "@/types";
import { useI18n } from "@/i18n";
import { getInitials } from "../hooks/member-utils";

interface MembersTableProps {
  users: AuthorizedUser[];
  isLoading: boolean;
  hasSearch: boolean;
  formatDate: (dateString?: string) => string;
  onEdit: (user: AuthorizedUser) => void;
  onDelete: (user: AuthorizedUser) => void;
}

export const MembersTable: React.FC<MembersTableProps> = ({
  users,
  isLoading,
  hasSearch,
  formatDate,
  onEdit,
  onDelete,
}) => {
  const { t } = useI18n();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[320px]">{t("members.colUser")}</TableHead>
          <TableHead className="w-[140px]">{t("members.colRoleName")}</TableHead>
          <TableHead className="w-[180px]">{t("members.colAccess")}</TableHead>
          <TableHead className="w-[180px]">{t("members.colDate")}</TableHead>
          <TableHead className="w-[90px]">
            <span className="sr-only">{t("common.actions")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i} aria-busy="true" data-testid="list-skeleton">
              <TableCell>
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-44" />
                  </div>
                  {i === 0 && <span className="sr-only">{t("members.loading")}</span>}
                </div>
              </TableCell>
              <TableCell><Skeleton className="h-5 w-16" /></TableCell>
              <TableCell><Skeleton className="h-5 w-20" /></TableCell>
              <TableCell><Skeleton className="h-4 w-24" /></TableCell>
              <TableCell><Skeleton className="h-8 w-16" /></TableCell>
            </TableRow>
          ))
        ) : users.length === 0 ? (
          <TableRow>
            <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
              <Users className="h-8 w-8 mx-auto mb-2 text-muted-foreground/50" />
              <p className="text-sm font-medium">{t("members.emptyTitle")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {hasSearch ? t("members.emptySearch") : t("members.emptyHint")}
              </p>
            </TableCell>
          </TableRow>
        ) : (
          users.map((member) => {
            const initials = getInitials(member.name, member.email);
            const isInvited = member.status === "invited";
            const dateLabel = isInvited ? member.invitedAt || member.createdAt : member.createdAt;

            return (
              <TableRow key={member.id || member.email} data-testid={`user-row-${member.email}`}>
                {/* Pengguna (Name & Email) */}
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-primary/10 text-primary font-semibold text-xs flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span data-testid="member-name" className="font-medium text-sm text-foreground truncate">
                        {member.name || member.email.split("@")[0]}
                      </span>
                      <span data-testid="member-email" className="text-xs text-muted-foreground truncate">
                        {member.email}
                      </span>
                    </div>
                  </div>
                </TableCell>

                {/* Peran (Role badge) */}
                <TableCell>
                  {member.role === "admin" ? (
                    <Badge
                      variant="default"
                      data-testid="role-badge-admin"
                      className="gap-1 bg-primary text-primary-foreground font-medium text-[11px]"
                    >
                      <Shield className="h-3 w-3" />
                      {t("members.roleAdmin")}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" data-testid="role-badge-member" className="gap-1 font-medium text-[11px]">
                      <UserIcon className="h-3 w-3" />
                      {t("members.roleMember")}
                    </Badge>
                  )}
                </TableCell>

                {/* Status Akses (Status badge) */}
                <TableCell>
                  {member.status === "active" ? (
                    <Badge
                      variant="default"
                      data-testid="status-badge-active"
                      className="gap-1 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium text-[11px]"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {t("members.badgeActive")}
                    </Badge>
                  ) : member.status === "invited" ? (
                    <Badge
                      variant="secondary"
                      data-testid="status-badge-invited"
                      className="gap-1 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-medium text-[11px]"
                    >
                      <Clock className="h-3 w-3" />
                      {t("members.badgeInvited")}
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      data-testid="status-badge-disabled"
                      className="gap-1 text-muted-foreground font-medium text-[11px]"
                    >
                      <XCircle className="h-3 w-3" />
                      {t("members.badgeDisabled")}
                    </Badge>
                  )}
                </TableCell>

                {/* Tanggal Bergabung / Diundang */}
                <TableCell>
                  <span className="text-xs text-muted-foreground">{formatDate(dateLabel)}</span>
                </TableCell>

                {/* Edit */}
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    data-testid={`edit-user-${member.email}`}
                    aria-label={t("members.editAria", { name: member.name || member.email })}
                    onClick={() => onEdit(member)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    data-testid={`delete-user-${member.email}`}
                    aria-label={t("members.deleteAria", { name: member.name || member.email })}
                    onClick={() => onDelete(member)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
};
