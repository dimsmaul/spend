import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import { useThemeStore, type ThemeMode } from "@/stores/themeStore";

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
  const current = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("theme.title")}</DialogTitle>
          <DialogDescription>{t("theme.desc")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          {MODES.map(({ mode, icon: Icon, key }) => (
            <Button
              key={mode}
              type="button"
              size="sm"
              variant={current === mode ? "secondary" : "outline"}
              aria-pressed={current === mode}
              onClick={() => setMode(mode)}
              className="gap-1.5"
            >
              <Icon className="h-3.5 w-3.5" />
              {t(key)}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
