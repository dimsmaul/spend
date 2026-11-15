import React from "react";
import { UserPlus, RefreshCw } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useMembersPage } from "../hooks/use-members-page";
import { useEditUserForm } from "../hooks/use-edit-user-form";
import { EditUserDialog } from "../components/edit-user-dialog";
import { useDeleteUser } from "../hooks/use-delete-user";
import { DeleteUserDialog } from "../components/delete-user-dialog";
import { MembersStats } from "../components/members-stats";
import { ListPagination } from "@/components/list-pagination";
import { MembersFilters } from "../components/members-filters";
import { MembersTable } from "../components/members-table";
import { InviteUserDialog } from "../components/invite-user-dialog";

export const MembersPage: React.FC = () => {
  const { t } = useI18n();
  const page = useMembersPage();
  const editForm = useEditUserForm();
  const deleteUser = useDeleteUser();

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="hidden lg:block">
          <h1 data-testid="members-page-title" className="text-2xl font-bold tracking-tight">
            {t("members.title")}
          </h1>
          <p className="hidden sm:block text-sm text-muted-foreground mt-0.5">{t("members.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => page.refetch()}
            disabled={page.isFetching}
            className="gap-1.5"
            title={t("members.refreshTitle")}
          >
            <RefreshCw className={`h-4 w-4 ${page.isFetching ? "animate-spin text-primary" : ""}`} />
            <span className="hidden sm:inline">{t("members.refresh")}</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            data-testid="open-invite-dialog-button"
            onClick={() => page.setIsInviteDialogOpen(true)}
            className="gap-1.5"
          >
            <UserPlus className="h-4 w-4" />
            <span>{t("members.inviteUser")}</span>
          </Button>
        </div>
      </div>

      <MembersStats totalCount={page.totalCount} activeCount={page.activeCount} invitedCount={page.invitedCount} />

      {/* Table & Filter Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold">{t("members.listTitle")}</CardTitle>
              <CardDescription className="text-xs">{t("members.listDesc")}</CardDescription>
            </div>

            <MembersFilters
              searchQuery={page.searchQuery}
              onSearchChange={page.setSearchQuery}
              statusFilter={page.statusFilter}
              onStatusChange={page.setStatusFilter}
              totalCount={page.totalCount}
              activeCount={page.activeCount}
              invitedCount={page.invitedCount}
            />
          </div>
        </CardHeader>

        <CardContent>
          <MembersTable
            users={page.pagination.pageItems}
            isLoading={page.isLoading}
            hasSearch={!!page.searchQuery}
            formatDate={page.formatDate}
            onEdit={editForm.open}
            onDelete={deleteUser.open}
          />
          <div className="px-4 pb-3">
            <ListPagination
              page={page.pagination.page}
              pageCount={page.pagination.pageCount}
              onPageChange={page.pagination.setPage}
            />
          </div>
        </CardContent>
      </Card>

      <EditUserDialog state={editForm} />
      <DeleteUserDialog state={deleteUser} />

      {/* Invite User Dialog */}
      <InviteUserDialog
        open={page.isInviteDialogOpen}
        onOpenChange={page.setIsInviteDialogOpen}
        onSuccess={() => page.refetch()}
      />
    </div>
  );
};

export default MembersPage;
