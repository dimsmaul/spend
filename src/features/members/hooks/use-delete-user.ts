import { useState } from "react";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n/useI18n";
import type { AuthorizedUser } from "@/types";
import { useRemoveUser } from "../query/queries";

/** Delete flow: ask for confirmation in a dialog, then remove the user. */
export function useDeleteUser() {
  const { t } = useI18n();
  const removeUserMutation = useRemoveUser();
  const run = useSingleFlight();

  const [deleting, setDeleting] = useState<AuthorizedUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (u: AuthorizedUser) => {
    setError(null);
    setDeleting(u);
  };

  const close = () => setDeleting(null);

  const confirm = async () => {
    if (!deleting) return;
    setError(null);
    try {
      const result = await removeUserMutation.mutateAsync(deleting.id || deleting.email);
      if (result.error) {
        setError(t(result.error.message));
        return;
      }
    } catch (err) {
      setError(t(err instanceof Error ? err.message : "common.somethingWrong"));
      return;
    }
    setDeleting(null);
  };

  return { deleting, open, close, confirm: () => run(confirm), error, isPending: removeUserMutation.isPending };
}
