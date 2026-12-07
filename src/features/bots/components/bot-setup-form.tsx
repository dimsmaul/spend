import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n";
import { setUpBot, type ManualStep, type Platform } from "../query/bots";

/** What each platform needs, and where those values are made. */
const SETUP = {
  // `text` leaves the command typed in, ready to send.
  telegram: { portal: "https://t.me/BotFather?text=%2Fnewbot", fields: ["token"] },
  discord: { portal: "https://discord.com/developers/applications", fields: ["bot_token", "client_secret"] },
  whatsapp: {
    portal: "https://developers.facebook.com/apps",
    fields: ["token", "phone_number_id", "waba_id", "app_secret"],
  },
} as const;

const HIDDEN = new Set(["token", "bot_token", "client_secret", "app_secret"]);

const PortalLink: React.FC<{ href: string; label: string }> = ({ href, label }) => (
  <Button type="button" variant="outline" render={<a href={href} target="_blank" rel="noreferrer noopener" />}>
    <ExternalLink data-icon="inline-start" />
    {label}
  </Button>
);

/**
 * Done once per platform, for everyone. The values go to the server and are never shown again.
 * `onLinkReady` gets the chat address to open, `onDone` closes the form.
 */
export const BotSetupForm: React.FC<{
  platform: Platform;
  name: string;
  onLinkReady: (url: string) => void;
  onDone: () => void;
}> = ({ platform, name, onLinkReady, onDone }) => {
  const { t } = useI18n();
  const client = useQueryClient();
  const run = useSingleFlight();
  const [values, setValues] = useState<Record<string, string>>({});
  const [manual, setManual] = useState<ManualStep[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { portal, fields } = SETUP[platform];

  /** Reads the status first, so the row already offers "Connect" when the form closes. */
  const finish = async () => {
    await client.invalidateQueries({ queryKey: ["bots"] });
    onDone();
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setError(null);
      if (fields.some((key) => !values[key]?.trim())) return setError(t("bots.setup.errFill"));
      setBusy(true);
      try {
        const result = await setUpBot(platform, values);
        setValues({});
        if (result.manual) setManual(result.manual);
        else {
          onLinkReady(result.url!);
          await finish();
        }
      } catch (err) {
        setError(err instanceof Error ? t(err.message) : t("bots.errors.failed"));
      } finally {
        setBusy(false);
      }
    });
  };

  if (manual) {
    return (
      <div className="space-y-3">
        <p className="text-sm">{t(`bots.setup.manual.${platform === "discord" ? "discord" : "whatsapp"}`)}</p>
        {manual.map((step) => (
          <div key={step.name} className="rounded-md bg-muted p-3">
            <p className="text-xs text-muted-foreground">{t(`bots.setup.values.${step.name}`)}</p>
            <code className="text-xs break-all select-all">{step.value}</code>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <PortalLink href={portal} label={t("bots.setup.open", { name })} />
          <Button type="button" onClick={() => void finish()}>
            {t("bots.setup.manualDone")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={save}>
      <FieldGroup className="gap-4">
        <FieldDescription>{t(`bots.setup.steps.${platform}`)}</FieldDescription>
        <div>
          <PortalLink href={portal} label={t("bots.setup.open", { name })} />
        </div>
        {fields.map((key) => (
          <Field key={key}>
            <FieldLabel htmlFor={`bot-${platform}-${key}`}>{t(`bots.setup.fields.${key}`)}</FieldLabel>
            <Input
              id={`bot-${platform}-${key}`}
              type={HIDDEN.has(key) ? "password" : "text"}
              // not a login: keep password managers from filling it
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              value={values[key] ?? ""}
              onChange={(e) => setValues((current) => ({ ...current, [key]: e.target.value }))}
            />
          </Field>
        ))}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="animate-spin" data-icon="inline-start" />}
            {t("bots.connect")}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            {t("common.cancel")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
};
