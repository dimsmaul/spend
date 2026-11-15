import { useRef, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useThemeStore } from "@/stores/themeStore";
import { removeBackgroundImage } from "../query/theme";
import { DEFAULT_BACKGROUND, type BackgroundSetting } from "../query/theme-presets";
import { useSaveBackground, useUploadBackgroundImage } from "../query/queries";

/** Logic of the theme dialog: colour mode, preset backgrounds, uploaded picture. */
export function useThemeDialog() {
  const { t } = useI18n();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const background = useThemeStore((s) => s.background);
  const setBackground = useThemeStore((s) => s.setBackground);
  const saveMutation = useSaveBackground();
  const uploadMutation = useUploadBackgroundImage();
  const run = useSingleFlight();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  /** Applies at once (so it feels instant), then saves; a failed save is reported but the look stays. */
  const apply = async (next: BackgroundSetting) => {
    const previous = background;
    setBackground(next);
    try {
      await saveMutation.mutateAsync(next);
    } catch (err) {
      setError(t(err instanceof Error ? err.message : "common.somethingWrong"));
      return false;
    }
    // the replaced upload is no longer referenced anywhere
    if (previous.type === "image" && (next.type !== "image" || next.path !== previous.path)) {
      void removeBackgroundImage(previous.path);
    }
    return true;
  };

  const choosePreset = (id: string) =>
    run(async () => {
      setError(null);
      await apply({ type: "preset", id });
    }, "apply");

  const reset = () =>
    run(async () => {
      setError(null);
      await apply(DEFAULT_BACKGROUND);
    }, "apply");

  const onFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be picked again later
    if (!file) return;
    return run(async () => {
      setError(null);
      try {
        const { url, path } = await uploadMutation.mutateAsync(file);
        await apply({ type: "image", url, path });
      } catch (err) {
        setError(t(err instanceof Error ? err.message : "common.somethingWrong"));
      }
    }, "apply");
  };

  return {
    mode,
    setMode,
    background,
    choosePreset,
    reset,
    fileInputRef,
    openFilePicker: () => fileInputRef.current?.click(),
    onFileChosen,
    error,
    isBusy: saveMutation.isPending || uploadMutation.isPending,
    isUploading: uploadMutation.isPending,
  };
}
