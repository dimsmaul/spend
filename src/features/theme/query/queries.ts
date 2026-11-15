import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useThemeStore } from "@/stores/themeStore";
import * as themeApi from "./theme";

/**
 * Pulls the background saved in the database into the store once signed in (so it follows you across
 * devices). A plain effect, not a query: it runs in the app shell, once, and must not need a QueryClient.
 */
export function useBackgroundSync(enabled: boolean) {
  const setBackground = useThemeStore((s) => s.setBackground);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    themeApi
      .fetchBackground()
      .then((saved) => {
        if (saved && !cancelled) setBackground(saved);
      })
      .catch(() => undefined); // offline / table missing: keep the locally remembered background
    return () => {
      cancelled = true;
    };
  }, [enabled, setBackground]);
}

export function useSaveBackground() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: themeApi.saveBackground,
    onSuccess: (saved) => queryClient.setQueryData(["theme-background"], saved),
  });
}

export function useUploadBackgroundImage() {
  return useMutation({ mutationFn: themeApi.uploadBackgroundImage });
}
