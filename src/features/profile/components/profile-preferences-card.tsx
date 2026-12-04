import React from "react";
import { DollarSign } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { useI18n } from "@/i18n";

interface ProfilePreferencesCardProps {
  currency: string;
  onCurrencyChange: (value: string) => void;
  currencyLocked: boolean;
  currencyError: string | null;
  useDecimals: boolean;
  onToggleDecimals: () => void;
}

export const ProfilePreferencesCard: React.FC<ProfilePreferencesCardProps> = ({
  currency,
  onCurrencyChange,
  currencyLocked,
  currencyError,
  useDecimals,
  onToggleDecimals,
}) => {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <DollarSign className="h-4 w-4" /> {t("profile.currencyTitle")}
        </CardTitle>
        <CardDescription>{t("profile.currencyDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-muted-foreground">{t("profile.mainCurrency")}</Label>
            <Select value={currency} disabled={currencyLocked} onValueChange={(val) => val && onCurrencyChange(val)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="IDR">{t("profile.currencyIDR")}</SelectItem>
                <SelectItem value="USD">{t("profile.currencyUSD")}</SelectItem>
                <SelectItem value="SGD">{t("profile.currencySGD")}</SelectItem>
                <SelectItem value="EUR">{t("profile.currencyEUR")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {currencyLocked ? t("profile.baseLockedHint") : t("profile.baseHint")}
            </p>
          </div>

          <div className="flex items-center justify-between pt-6 sm:pt-4">
            <div>
              <span className="text-sm font-medium block">{t("profile.showDecimals")}</span>
              <span className="text-xs text-muted-foreground">{t("profile.showDecimalsDesc")}</span>
            </div>
            <Toggle
              variant="outline"
              size="sm"
              pressed={useDecimals}
              onPressedChange={onToggleDecimals}
              className="data-pressed:bg-primary data-pressed:text-primary-foreground"
            >
              {useDecimals ? t("profile.on") : t("profile.off")}
            </Toggle>
          </div>
        </div>
        {currencyError && (
          <p role="alert" className="text-sm text-destructive">
            {currencyError}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
