import React, { useContext, useEffect, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n/useI18n";
import { onRecurringRun, runRecurringAndRefresh } from "../hooks/use-recurring-runner";

/**
 * Mounted under the authenticated layout: runs due recurring rules once after login / app load
 * and shows a small translated notice with the outcome. Renders nothing when logged out.
 */
export const RecurringAutoRunner: React.FC = () => {
  const { t } = useI18n();
  const { user } = useAuth();
  const queryClient = useContext(QueryClientContext);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    return onRecurringRun((result) => {
      if ("fatal" in result) {
        setNotice({ text: t("recurring.autoRun.error", { message: t(result.fatal) }), isError: true });
      } else if (result.errors.length > 0) {
        setNotice({
          text: t("recurring.autoRun.error", { message: t(result.errors[0].message) }),
          isError: true,
        });
      } else if (result.created > 0) {
        setNotice({ text: t("recurring.autoRun.created", { count: result.created }), isError: false });
      }
    });
  }, [t]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId || !queryClient) return;
    void runRecurringAndRefresh(queryClient);
    // A tab can stay open for days: catch up whenever it is shown again (as the mobile app does on
    // returning to the foreground). Overlapping runs share one, see runRecurringAndRefresh.
    const onVisible = () => {
      if (document.visibilityState === "visible") void runRecurringAndRefresh(queryClient, { quietOnFailure: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId, queryClient]);

  if (!user || !notice) return null;

  return (
    <div
      role={notice.isError ? "alert" : "status"}
      className={`fixed bottom-20 right-4 lg:bottom-4 z-50 flex max-w-sm items-start gap-2 rounded-lg border bg-card p-3 text-xs shadow-lg ${
        notice.isError ? "border-destructive text-destructive" : ""
      }`}
    >
      <span className="flex-1">{notice.text}</span>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-5 w-5"
        aria-label={t("common.close")}
        onClick={() => setNotice(null)}
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
};
