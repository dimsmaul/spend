import React from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { useI18n } from "@/i18n";

interface PwaInstallBannerProps {
  className?: string;
  onInstall?: () => void;
  onDismiss?: () => void;
}

export const PwaInstallBanner: React.FC<PwaInstallBannerProps> = ({
  className = "",
  onInstall,
  onDismiss,
}) => {
  const { t } = useI18n();
  const { isInstallable, isStandalone, isDismissed, promptToInstall, dismissPrompt } =
    usePwaInstall();

  if (!isInstallable || isStandalone || isDismissed) {
    return null;
  }

  const handleInstall = async () => {
    const accepted = await promptToInstall();
    if (accepted) {
      onInstall?.();
    }
  };

  const handleDismiss = () => {
    dismissPrompt();
    onDismiss?.();
  };

  return (
    <div
      data-testid="pwa-install-banner"
      role="banner"
      className={`relative overflow-hidden rounded-xl border border-border/60 bg-card/95 backdrop-blur p-4 shadow-md transition-all ${className}`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-background overflow-hidden">
            <img
              src="/icon-192.png"
              alt="Spend"
              className="h-8 w-8 object-contain"
              onError={(e) => {
                // Fallback to icon if image fails to load
                (e.currentTarget as HTMLElement).style.display = "none";
              }}
            />
            <Download className="h-5 w-5 text-primary absolute" style={{ zIndex: 0 }} />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold tracking-tight text-foreground truncate">
              {t("pwa.title")}
            </h4>
            <p className="text-xs text-muted-foreground truncate">
              {t("pwa.description")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {t("pwa.later")}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleInstall}
            className="text-xs gap-1.5 shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            {t("pwa.install")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={handleDismiss}
            className="text-muted-foreground hover:text-foreground hidden sm:inline-flex"
            aria-label={t("common.close")}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
