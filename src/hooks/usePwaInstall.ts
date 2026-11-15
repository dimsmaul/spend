import { useEffect } from "react";
import { acquirePwaListeners, usePwaStore } from "@/stores/pwaStore";

export type { BeforeInstallPromptEvent } from "@/stores/pwaStore";

export interface UsePwaInstallReturn {
  isInstallable: boolean;
  isStandalone: boolean;
  isDismissed: boolean;
  promptToInstall: () => Promise<boolean>;
  dismissPrompt: () => void;
}

/** Thin selector over the PWA store; registers the browser listeners while mounted. */
export function usePwaInstall(): UsePwaInstallReturn {
  const deferredPrompt = usePwaStore((s) => s.deferredPrompt);
  const isStandalone = usePwaStore((s) => s.isStandalone);
  const isDismissed = usePwaStore((s) => s.isDismissed);
  const promptToInstall = usePwaStore((s) => s.promptToInstall);
  const dismissPrompt = usePwaStore((s) => s.dismissPrompt);

  useEffect(() => acquirePwaListeners(), []);

  return {
    isInstallable: Boolean(deferredPrompt) && !isStandalone,
    isStandalone,
    isDismissed,
    promptToInstall,
    dismissPrompt,
  };
}
