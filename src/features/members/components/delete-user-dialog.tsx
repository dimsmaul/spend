import React from "react";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import type { useDeleteUser } from "../hooks/use-delete-user";

interface DeleteUserDialogProps {
  state: ReturnType<typeof useDeleteUser>;
}

export const DeleteUserDialog: React.FC<DeleteUserDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { deleting } = state;

  return (
    <Dialog open={!!deleting} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("members.deleteTitle")}</DialogTitle>
          <DialogDescription>
            {t("members.deleteConfirm", { name: deleting?.name || deleting?.email || "" })}
          </DialogDescription>
        </DialogHeader>

        {state.error && (
          <Alert variant="destructive" data-testid="delete-user-error" className="p-2.5 text-xs">
            {state.error}
          </Alert>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" data-testid="cancel-delete-user" onClick={state.close}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            data-testid="confirm-delete-user"
            disabled={state.isPending}
            onClick={state.confirm}
          >
            {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
            {t("members.deleteSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
