import React from "react";
import { Controller } from "react-hook-form";
import { Loader2, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { goalProgress } from "@/features/goals";
import { useI18n } from "@/i18n/useI18n";
import type { useLinkGoalsForm } from "../hooks/use-link-goals-form";

interface LinkGoalsDialogProps {
  state: ReturnType<typeof useLinkGoalsForm>;
}

export const LinkGoalsDialog: React.FC<LinkGoalsDialogProps> = ({ state }) => {
  const { t, formatCurrency } = useI18n();
  const { form, onSubmit, goals, linking } = state;

  return (
    <Dialog open={!!linking} onOpenChange={(open) => !open && state.close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            {t("wallets.link.title", { name: linking?.name ?? "" })}
          </DialogTitle>
        </DialogHeader>
        <form id="link-goals-form" onSubmit={form.handleSubmit(onSubmit)} className="py-2">
          <FieldGroup className="gap-3">
            <p className="text-xs text-muted-foreground">{t("wallets.link.description")}</p>
            {goals.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-4 text-center">{t("wallets.link.empty")}</p>
            ) : (
              <Controller
                name="goal_ids"
                control={form.control}
                render={({ field }) => (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {goals.map((g) => {
                      const isLinked = field.value.includes(g.id);
                      return (
                        <Label
                          key={g.id}
                          className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-colors ${
                            isLinked ? "bg-primary/5 border-primary" : "hover:bg-muted/50"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Checkbox
                              checked={isLinked}
                              onCheckedChange={() =>
                                field.onChange(
                                  isLinked ? field.value.filter((id) => id !== g.id) : [...field.value, g.id]
                                )
                              }
                            />
                            <div>
                              <p className="text-sm font-medium">
                                {g.icon || "🎯"} {g.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t("wallets.link.targetLine", {
                                  target: formatCurrency(g.target_amount),
                                  saved: formatCurrency(g.current_amount),
                                })}
                              </p>
                            </div>
                          </div>
                          <Badge variant="secondary" className="text-[10px]">
                            {goalProgress(g.current_amount, g.target_amount)}%
                          </Badge>
                        </Label>
                      );
                    })}
                  </div>
                )}
              />
            )}
            {state.error && (
              <p role="alert" className="text-xs text-destructive">
                {state.error}
              </p>
            )}
          </FieldGroup>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={state.close}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={state.isPending}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("wallets.link.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
