import React from "react";
import { Sparkles, Zap } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { ScanMode, LLMProvider, ProviderConfig } from "../receipt";

interface ScanModeTabsProps {
  mode: ScanMode;
  onModeChange: (mode: ScanMode) => void;
  isScanning: boolean;
  providers: ProviderConfig[];
  selectedProvider: LLMProvider | undefined;
  onProviderChange: (provider: LLMProvider) => void;
}

export const ScanModeTabs: React.FC<ScanModeTabsProps> = ({
  mode,
  onModeChange,
  isScanning,
  providers,
  selectedProvider,
  onProviderChange,
}) => {
  const { t } = useI18n();

  return (
    <>
      {/* Mode Selector Tabs */}
      <Tabs value={mode} onValueChange={(val) => onModeChange(val as ScanMode)} className="w-full">
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger
            value="fast"
            disabled={isScanning}
            data-testid="tab-mode-fast"
            className="gap-1.5 text-xs"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>{t("transactions.modeFast")}</span>
          </TabsTrigger>
          <TabsTrigger
            value="smart"
            disabled={isScanning}
            data-testid="tab-mode-smart"
            className="gap-1.5 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("transactions.modeSmart")}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Provider Selection Bar (Only in Mode Cerdas) */}
      {mode === "smart" && providers.length > 1 && (
        <div className="flex items-center justify-between text-xs bg-muted/50 p-2 rounded-md border">
          <span className="text-muted-foreground font-medium">{t("transactions.aiModel")}</span>
          <Select
            value={selectedProvider}
            onValueChange={(val) => onProviderChange(val as LLMProvider)}
            disabled={isScanning}
          >
            <SelectTrigger className="h-7 text-xs w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {providers.map((cp) => (
                <SelectItem key={cp.provider} value={cp.provider}>
                  {cp.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </>
  );
};
