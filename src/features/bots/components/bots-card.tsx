import React, { useState } from "react";
import { Bot as BotIcon, ExternalLink, Gamepad2, Loader2, MessageCircle, Send, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/confirm-provider";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n";
import { connectBot, useBots, useDisconnectBot, type Bot, type Platform } from "../query/bots";
import { BotSetupForm } from "./bot-setup-form";

const LOOK: Record<Platform, { icon: LucideIcon; name: string }> = {
  telegram: { icon: Send, name: "Telegram" },
  discord: { icon: Gamepad2, name: "Discord" },
  whatsapp: { icon: MessageCircle, name: "WhatsApp" },
};

const BotRow: React.FC<{ bot: Bot }> = ({ bot }) => {
  const { t } = useI18n();
  const confirm = useConfirm();
  const disconnect = useDisconnectBot();
  const run = useSingleFlight();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The setup form: the first time through "Connect", later to replace the bot. */
  const [settingUp, setSettingUp] = useState(false);
  /**
   * The chat address with a one-time code. Shown as a link to click rather than opened from
   * script: a window opened after an await is blocked as a popup.
   */
  const [link, setLink] = useState<string | null>(null);
  const { icon: Icon, name } = LOOK[bot.platform];

  const attempt = (action: () => Promise<void>) =>
    run(async () => {
      setError(null);
      setBusy(true);
      try {
        await action();
      } catch (err) {
        setError(err instanceof Error ? t(err.message) : t("bots.errors.failed"));
      } finally {
        setBusy(false);
      }
    });

  const connect = () => attempt(async () => setLink(await connectBot(bot.platform)));

  const remove = () =>
    attempt(async () => {
      if (!(await confirm(t("bots.disconnectConfirm", { name }), { confirmLabel: t("bots.disconnect") }))) return;
      await disconnect.mutateAsync(bot.platform);
    });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{name}</p>
          <p className="text-xs text-muted-foreground">
            {bot.linked
              ? t("bots.connectedAs", { label: bot.label || name })
              : t(bot.available ? `bots.hint.${bot.platform}` : "bots.firstTime")}
          </p>
        </div>
        {!settingUp &&
          (bot.linked ? (
            <Button variant="destructive" size="sm" disabled={busy} onClick={remove}>
              {t("bots.disconnect")}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={busy}
              onClick={bot.available ? connect : () => setSettingUp(true)}
            >
              {busy && <Loader2 className="animate-spin" data-icon="inline-start" />}
              {t("bots.connect")}
            </Button>
          ))}
      </div>

      {link && !bot.linked && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted p-3">
          <p className="flex-1 text-sm">{t("bots.linkReady")}</p>
          <Button
            size="sm"
            render={<a href={link} target="_blank" rel="noreferrer noopener" onClick={() => setLink(null)} />}
          >
            <ExternalLink data-icon="inline-start" />
            {t("bots.open", { name })}
          </Button>
        </div>
      )}

      {settingUp ? (
        <BotSetupForm
          platform={bot.platform}
          name={name}
          onLinkReady={setLink}
          onDone={() => setSettingUp(false)}
        />
      ) : (
        bot.available && (
          <Button variant="link" size="sm" className="h-auto px-0 text-muted-foreground" onClick={() => setSettingUp(true)}>
            {t("bots.replace")}
          </Button>
        )
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

/** Settings card: send receipt photos to a chat bot; drafts land in the Inbox. */
export const BotsCard: React.FC = () => {
  const { t } = useI18n();
  const bots = useBots();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BotIcon className="h-4 w-4" /> {t("bots.title")}
        </CardTitle>
        <CardDescription>{t("bots.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {bots.isLoading && <Skeleton className="h-32 w-full" />}
        {bots.error && (
          <p role="alert" className="text-sm text-destructive">
            {t(bots.error.message)}
          </p>
        )}
        {bots.data?.map((bot, i) => (
          <React.Fragment key={bot.platform}>
            {i > 0 && <Separator />}
            <BotRow bot={bot} />
          </React.Fragment>
        ))}
        <p className="text-xs text-muted-foreground">{t("bots.privacy")}</p>
      </CardContent>
    </Card>
  );
};
