import React from "react";
import { useI18n } from "@/i18n";
import { CutoffCard } from "@/features/cutoff";
import { CategoriesCard, CategoryRulesCard } from "@/features/categories";
import { AiSettingsCard } from "@/features/ai";
import { BotsCard } from "@/features/bots";
import { useSettingsPage } from "../hooks/use-settings-page";
import { usePinForm } from "../hooks/use-pin-form";
import { ProfilePreferencesCard } from "../components/profile-preferences-card";
import { ProfileSecurityCard } from "../components/profile-security-card";
import { ProfileBackupCard } from "../components/profile-backup-card";
import { PinDialog } from "../components/pin-dialog";

export const SettingsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useSettingsPage();
  const pinForm = usePinForm(page.markPinEnabled);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("settings.title")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">{t("settings.subtitle")}</p>
      </div>

      <ProfilePreferencesCard
        currency={page.currency}
        onCurrencyChange={page.setCurrency}
        currencyLocked={page.currencyLocked}
        currencyError={page.currencyError}
        useDecimals={page.useDecimals}
        onToggleDecimals={page.toggleDecimals}
      />
      <CutoffCard />
      <CategoriesCard />
      <CategoryRulesCard />
      <AiSettingsCard />
      <BotsCard />
      <ProfileSecurityCard pinEnabled={page.pinEnabled} onOpenPin={pinForm.open} />
      <ProfileBackupCard onExportJson={page.exportJson} onExportCsv={page.exportCsv} />

      <PinDialog state={pinForm} />
    </div>
  );
};
