import React from "react";
import { InviteUserDialog } from "@/features/members";
import { useI18n } from "@/i18n";
import { useProfilePage } from "../hooks/use-profile-page";
import { ProfileInfoCard } from "../components/profile-info-card";
import { ProfileMembersCard } from "../components/profile-members-card";
import { ProfileSessionCard } from "../components/profile-session-card";

export const ProfilePage: React.FC = () => {
  const { t } = useI18n();
  const page = useProfilePage();

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("profile.title")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">{t("profile.subtitle")}</p>
      </div>

      <ProfileInfoCard name={page.name} onNameChange={page.setName} email={page.email} />
      <ProfileMembersCard
        totalMembers={page.totalMembers}
        activeMembers={page.activeMembers}
        invitedMembers={page.invitedMembers}
        onOpenMembers={page.goToMembers}
        onInvite={() => page.setIsInviteDialogOpen(true)}
      />
      <ProfileSessionCard
        email={page.user?.email ?? null}
        isLoggedIn={!!page.user}
        onSignOut={() => page.signOut()}
        onLogin={page.goToLogin}
      />

      {/* Invite User Dialog */}
      <InviteUserDialog open={page.isInviteDialogOpen} onOpenChange={page.setIsInviteDialogOpen} />
    </div>
  );
};
