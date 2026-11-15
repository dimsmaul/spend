import React from "react";
import { Check, ImagePlus, Loader2, Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import type { ThemeMode } from "@/stores/themeStore";
import { useThemeDialog } from "../hooks/use-theme-dialog";
import { BACKGROUND_PRESETS, backgroundCss } from "../query/theme-presets";

interface ThemeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MODES: Array<{ mode: ThemeMode; icon: React.ElementType; key: string }> = [
  { mode: "light", icon: Sun, key: "common.themeLight" },
  { mode: "dark", icon: Moon, key: "common.themeDark" },
  { mode: "system", icon: Monitor, key: "common.themeSystem" },
];

export const ThemeDialog: React.FC<ThemeDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useI18n();
  const state = useThemeDialog();
  // swatches preview the colours of the scheme that is on screen right now
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const image = state.background.type === "image" ? state.background : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("theme.title")}</DialogTitle>
          <DialogDescription>{t("theme.desc")}</DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("theme.modeLabel")}</h3>
          <div className="grid grid-cols-3 gap-2">
            {MODES.map(({ mode, icon: Icon, key }) => (
              <Button
                key={mode}
                type="button"
                size="sm"
                variant={state.mode === mode ? "secondary" : "outline"}
                aria-pressed={state.mode === mode}
                onClick={() => state.setMode(mode)}
                className="gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" />
                {t(key)}
              </Button>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("theme.backgroundLabel")}</h3>
          <div className="grid grid-cols-3 gap-2">
            {BACKGROUND_PRESETS.map((p) => {
              const selected = state.background.type === "preset" && state.background.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={state.isBusy}
                  aria-pressed={selected}
                  aria-label={t(`theme.presets.${p.id}`)}
                  onClick={() => state.choosePreset(p.id)}
                  className="group flex flex-col items-center gap-1.5 rounded-2xl p-1.5 text-xs disabled:opacity-60"
                >
                  <span
                    className={`relative block h-14 w-full rounded-xl border bg-background ${
                      selected ? "ring-2 ring-foreground" : "border-white/40"
                    }`}
                    style={{ backgroundImage: backgroundCss({ type: "preset", id: p.id }, dark) }}
                  >
                    {selected && <Check className="absolute right-1 top-1 h-4 w-4 rounded-full bg-foreground p-0.5 text-background" />}
                  </span>
                  <span className="text-muted-foreground">{t(`theme.presets.${p.id}`)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-medium text-muted-foreground">{t("theme.imageLabel")}</h3>
          {image && (
            <div
              data-testid="theme-image-preview"
              className="h-24 w-full rounded-xl border border-white/40 bg-cover bg-center"
              style={{ backgroundImage: `url("${encodeURI(image.url)}")` }}
            />
          )}
          <input
            ref={state.fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="theme-image-input"
            onChange={state.onFileChosen}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={state.isBusy} onClick={state.openFilePicker}>
              {state.isUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
              {t("theme.upload")}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5" disabled={state.isBusy} onClick={state.reset}>
              <RotateCcw className="h-3.5 w-3.5" />
              {t("theme.reset")}
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">{t("theme.uploadHint")}</p>
        </section>

        {state.error && (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};
