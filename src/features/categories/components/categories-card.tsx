import React from "react";
import { Check, Lock, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/useI18n";
import { useCategoriesCard } from "../hooks/use-categories-card";

/** Settings card: the category list. Renaming rewrites every record that uses the old name. */
export const CategoriesCard: React.FC = () => {
  const { t } = useI18n();
  const s = useCategoriesCard();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Tag className="h-4 w-4" /> {t("categories.title")}
        </CardTitle>
        <CardDescription>{t("categories.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {s.isLoading ? (
          <div aria-busy="true" data-testid="list-skeleton" className="space-y-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <ul className="space-y-1.5" aria-label={t("categories.listAria")}>
            {s.categories.map((category) => {
              const locked = s.isLocked(category.name);
              return (
                <li key={category.id} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                  {s.editingId === category.id ? (
                    <form
                      className="flex flex-1 items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void s.saveEdit();
                      }}
                    >
                      <Input
                        autoFocus
                        className="h-7"
                        value={s.editName}
                        onChange={(e) => s.setEditName(e.target.value)}
                        aria-label={t("categories.name")}
                      />
                      <Button type="submit" size="icon" variant="ghost" className="h-7 w-7" disabled={s.busy} aria-label={t("categories.save")}>
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={s.cancelEdit} aria-label={t("common.cancel")}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate font-medium">{category.name}</span>
                      {locked ? (
                        <Lock className="mx-2 h-3.5 w-3.5 text-muted-foreground" aria-label={t("categories.locked")} />
                      ) : (
                        <>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={s.busy}
                            onClick={() => s.startEdit(category.id)} aria-label={t("categories.rename", { name: category.name })}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" disabled={s.busy}
                            onClick={() => void s.del(category.id)} aria-label={t("categories.delete", { name: category.name })}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void s.add();
          }}
        >
          <Input
            value={s.newName}
            onChange={(e) => s.setNewName(e.target.value)}
            placeholder={t("categories.newName")}
            aria-label={t("categories.newName")}
          />
          <Button type="submit" disabled={s.busy}>
            <Plus data-icon="inline-start" /> {t("categories.add")}
          </Button>
        </form>
        {s.error && (
          <p role="alert" className="text-sm text-destructive">
            {s.error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{t("categories.renameHint")} {t("categories.lockedNote")}</p>
      </CardContent>
    </Card>
  );
};
