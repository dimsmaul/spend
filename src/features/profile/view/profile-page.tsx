import React from "react";
import { InviteUserDialog } from "@/features/members";
import { useI18n } from "@/i18n";
import { CutoffCard } from "@/features/cutoff";
import { useProfilePage } from "../hooks/use-profile-page";
import { usePinForm } from "../hooks/use-pin-form";
import { ProfileInfoCard } from "../components/profile-info-card";
import { ProfilePreferencesCard } from "../components/profile-preferences-card";
import { ProfileSecurityCard } from "../components/profile-security-card";
import { ProfileMembersCard } from "../components/profile-members-card";
import { ProfileSessionCard } from "../components/profile-session-card";
import { ProfileBackupCard } from "../components/profile-backup-card";
import { ProfilePwaCard } from "../components/profile-pwa-card";
import { PinDialog } from "../components/pin-dialog";

export const ProfilePage: React.FC = () => {
  const { t } = useI18n();
  const page = useProfilePage();
  const pinForm = usePinForm(page.markPinEnabled);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("profile.title")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">{t("profile.subtitle")}</p>
      </div>

      <ProfileInfoCard name={page.name} onNameChange={page.setName} email={page.email} />
      <ProfilePreferencesCard
        currency={page.currency}
        onCurrencyChange={page.setCurrency}
        useDecimals={page.useDecimals}
        onToggleDecimals={page.toggleDecimals}
      />
      <CutoffCard />
      <ProfileSecurityCard pinEnabled={page.pinEnabled} onOpenPin={pinForm.open} />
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
      <ProfileBackupCard onExportJson={page.exportJson} onExportCsv={page.exportCsv} />
      <ProfilePwaCard
        isStandalone={page.isStandalone}
        isInstallable={page.isInstallable}
        onInstall={() => page.promptToInstall()}
      />

      <PinDialog state={pinForm} />

      {/* Invite User Dialog */}
      <InviteUserDialog open={page.isInviteDialogOpen} onOpenChange={page.setIsInviteDialogOpen} />
    </div>
  );
};
