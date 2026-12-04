import React from "react";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Tags, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/useI18n";
import { useCategoryRulesCard } from "../hooks/use-category-rules-card";

/** Settings card: patterns that put a transaction into a category by its description. */
export const CategoryRulesCard: React.FC = () => {
  const { t } = useI18n();
  const s = useCategoryRulesCard();
  const winner = s.matches[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Tags className="h-4 w-4" /> {t("categoryRules.title")}
        </CardTitle>
        <CardDescription>{t("categoryRules.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        {s.isLoading ? (
          <div aria-busy="true" data-testid="list-skeleton" className="space-y-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <FieldGroup className="gap-4">
            {s.rules.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("categoryRules.empty")}</p>
            ) : (
              <ol className="space-y-1.5" aria-label={t("categoryRules.listAria")}>
                {s.rules.map((rule, index) => (
                  <li
                    key={rule.id}
                    data-testid="category-rule"
                    className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${rule.id === s.editingId ? "border-primary" : ""}`}
                  >
                    <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                    <code className="min-w-0 flex-1 truncate rounded bg-muted px-1.5 py-0.5 text-xs">{rule.pattern}</code>
                    <span className="shrink-0 text-muted-foreground">→</span>
                    <span className="max-w-[10rem] shrink-0 truncate font-medium">{rule.category}</span>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={s.busy || index === 0}
                      onClick={() => s.move(rule.id, -1)} aria-label={t("categoryRules.moveUp", { pattern: rule.pattern })}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={s.busy || index === s.rules.length - 1}
                      onClick={() => s.move(rule.id, 1)} aria-label={t("categoryRules.moveDown", { pattern: rule.pattern })}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={s.busy}
                      onClick={() => s.startEdit(rule.id)} aria-label={t("categoryRules.edit", { pattern: rule.pattern })}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" disabled={s.busy}
                      onClick={() => s.remove(rule.id)} aria-label={t("categoryRules.delete", { pattern: rule.pattern })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ol>
            )}

            <form
              className="grid gap-3 rounded-md border p-3 sm:grid-cols-[12rem_1fr_auto] sm:items-start"
              onSubmit={(e) => {
                e.preventDefault();
                void s.submit();
              }}
            >
              <Field className="gap-1">
                <FieldLabel htmlFor="category-rule-category" className="text-xs text-muted-foreground">{t("categoryRules.category")}</FieldLabel>
                <Select value={s.categoryId || null} onValueChange={(v) => v && s.setCategoryId(v)}>
                  <SelectTrigger id="category-rule-category">
                    <SelectValue placeholder={t("categoryRules.pickCategory")}>
                      {(id: string | null) => s.categories.find((c) => c.id === id)?.name ?? t("categoryRules.pickCategory")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {s.categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field className="gap-1" data-invalid={!!s.patternError}>
                <FieldLabel htmlFor="category-rule-pattern" className="text-xs text-muted-foreground">{t("categoryRules.pattern")}</FieldLabel>
                <Input
                  id="category-rule-pattern"
                  value={s.pattern}
                  onChange={(e) => s.setPattern(e.target.value)}
                  placeholder="GOJEK|GRAB"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={!!s.patternError}
                  className="font-mono"
                />
                {s.patternError ? (
                  <p role="alert" className="text-xs text-destructive">{s.patternError}</p>
                ) : (
                  <FieldDescription>{t("categoryRules.patternHint")}</FieldDescription>
                )}
              </Field>
              <div className="flex gap-2 sm:pt-5">
                <Button type="submit" disabled={!s.canSubmit} className="gap-1.5">
                  {s.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {s.editingId ? t("categoryRules.saveEdit") : t("categoryRules.add")}
                </Button>
                {s.editingId && (
                  <Button type="button" variant="ghost" size="icon" onClick={s.cancelEdit} aria-label={t("common.cancel")}>
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </form>

            {s.error && <p role="alert" className="text-xs text-destructive">{s.error}</p>}

            <Field className="gap-1">
              <FieldLabel htmlFor="category-rule-sample" className="text-xs text-muted-foreground">{t("categoryRules.testLabel")}</FieldLabel>
              <Input
                id="category-rule-sample"
                value={s.sample}
                onChange={(e) => s.setSample(e.target.value)}
                placeholder={t("categoryRules.testPlaceholder")}
                autoComplete="off"
              />
              {s.sample.trim() && (
                <div role="status" data-testid="category-rule-test" className="space-y-0.5 text-xs text-muted-foreground">
                  <p>
                    {winner
                      ? t("categoryRules.testWinner", { n: s.rules.findIndex((r) => r.id === winner.id) + 1, category: winner.category })
                      : t("categoryRules.testNone")}
                  </p>
                  {s.matches.length > 1 && (
                    <p>
                      {t("categoryRules.testAlso", {
                        list: s.matches.slice(1).map((r) => `${s.rules.findIndex((x) => x.id === r.id) + 1} (${r.category})`).join(", "),
                      })}
                    </p>
                  )}
                  {s.draftMatches !== null && (
                    <p>{s.draftMatches ? t("categoryRules.testDraftYes") : t("categoryRules.testDraftNo")}</p>
                  )}
                </div>
              )}
            </Field>
          </FieldGroup>
        )}
      </CardContent>
    </Card>
  );
};
