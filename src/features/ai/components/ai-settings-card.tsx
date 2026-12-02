import React, { useState } from "react";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n";
import { useAiStatus, useSaveAi, type AiStatus, type Provider } from "../query/ai";

const NAMES: Record<Provider, string> = { openrouter: "OpenRouter", anthropic: "Anthropic" };
const KEY_PAGES: Record<Provider, string> = {
  openrouter: "https://openrouter.ai/settings/keys",
  anthropic: "https://platform.claude.com/settings/keys",
};

const Settings: React.FC<{ status: AiStatus }> = ({ status }) => {
  const { t } = useI18n();
  const save = useSaveAi();
  const [provider, setProvider] = useState<Provider>(status.provider);
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const chosen = status.providers.find((p) => p.id === provider)!;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    setError(null);
    setSaved(false);
    if (!key.trim() && !chosen.hasKey) return setError(t("aiSettings.errors.no_key"));
    try {
      await save.mutateAsync({ provider, key: key.trim() });
      setKey("");
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? t(err.message) : t("aiSettings.errors.failed"));
    }
  };

  return (
    <form onSubmit={submit}>
      <FieldGroup>
        <Field>
          <FieldLabel>{t("aiSettings.provider")}</FieldLabel>
          <ToggleGroup
            multiple={false}
            value={[provider]}
            onValueChange={(value) => {
              if (!value[0]) return;
              setProvider(value[0] as Provider);
              setKey("");
              setError(null);
              setSaved(false);
            }}
            variant="outline"
            spacing={0}
          >
            {status.providers.map((p) => (
              <ToggleGroupItem key={p.id} value={p.id} className="px-4">
                {NAMES[p.id]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <FieldDescription>
            {t("aiSettings.inUse")}: {NAMES[status.provider]} · {t("aiSettings.model")}: {chosen.model}
          </FieldDescription>
        </Field>

        <Field data-invalid={error ? true : undefined}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="ai-key">{t("aiSettings.key")}</FieldLabel>
            <Badge variant={chosen.hasKey ? "default" : "secondary"}>
              {t(chosen.hasKey ? "aiSettings.keySaved" : "aiSettings.keyMissing")}
            </Badge>
          </div>
          <Input
            id="ai-key"
            type="password"
            // not a login: keep password managers from filling it
            autoComplete="new-password"
            autoCapitalize="none"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
          <FieldDescription>{chosen.hasKey ? t("aiSettings.keyKeep") : t("aiSettings.keyPaste")}</FieldDescription>
        </Field>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="text-sm text-muted-foreground">
            {t("aiSettings.saved")}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {t("aiSettings.save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            render={<a href={KEY_PAGES[provider]} target="_blank" rel="noreferrer noopener" />}
          >
            <ExternalLink data-icon="inline-start" />
            {t("aiSettings.getKey", { name: NAMES[provider] })}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
};

/** Which AI provider the whole project uses, and its key. Any member may change it. */
export const AiSettingsCard: React.FC = () => {
  const { t } = useI18n();
  const status = useAiStatus();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4" /> {t("aiSettings.title")}
        </CardTitle>
        <CardDescription>{t("aiSettings.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {status.isLoading && <Skeleton className="h-40 w-full" />}
        {status.error && (
          <p role="alert" className="text-sm text-destructive">
            {t(status.error.message)}
          </p>
        )}
        {status.data && <Settings status={status.data} />}
      </CardContent>
    </Card>
  );
};
