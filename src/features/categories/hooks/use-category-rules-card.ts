import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import { useCategories, useCategoryRuleMutations, useCategoryRules } from "../query/queries";
import { compilePattern, createMatcher } from "../rules";

export function useCategoryRulesCard() {
  const { t } = useI18n();
  const { data: rules = [], isLoading } = useCategoryRules();
  const { data: categories = [] } = useCategories();
  const mutations = useCategoryRuleMutations();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [pattern, setPattern] = useState("");
  const [sample, setSample] = useState("");
  const [error, setError] = useState<string | null>(null);

  const matcher = useMemo(() => createMatcher(rules), [rules]);
  const compiled = useMemo(() => compilePattern(pattern), [pattern]);
  // Nothing is said about a pattern until something is typed.
  const patternError = !pattern.trim() || compiled.ok
    ? null
    : `${t(`categoryRules.errors.${compiled.error}`)}${compiled.error === "syntax" && compiled.detail ? ` (${compiled.detail})` : ""}`;

  const matches = sample.trim() ? matcher.all(sample) : [];
  const draftMatches = sample.trim() && compiled.ok ? compiled.regex.test(sample) : null;
  const busy = Object.values(mutations).some((m) => m.isPending);

  const messageOf = (err: unknown) =>
    err instanceof Error && err.message.startsWith("categoryRules.") ? t(err.message) : t("common.somethingWrong");

  const reset = () => {
    setEditingId(null);
    setPattern("");
    setError(null);
  };

  const submit = async () => {
    if (busy || !categoryId || !compiled.ok) return;
    setError(null);
    try {
      if (editingId) await mutations.update.mutateAsync({ id: editingId, categoryId, pattern });
      else await mutations.create.mutateAsync({ categoryId, pattern });
      reset();
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    }
  };

  return {
    rules,
    categories,
    isLoading,
    busy,
    editingId,
    categoryId,
    setCategoryId,
    pattern,
    setPattern,
    patternError,
    canSubmit: !busy && !!categoryId && compiled.ok,
    sample,
    setSample,
    matches,
    draftMatches,
    error,
    submit,
    cancelEdit: reset,
    startEdit: (id: string) => {
      const rule = rules.find((r) => r.id === id);
      if (!rule) return;
      setEditingId(id);
      setCategoryId(rule.categoryId);
      setPattern(rule.pattern);
      setError(null);
    },
    remove: (id: string) =>
      run(async () => {
        await mutations.remove.mutateAsync(id);
        if (editingId === id) reset();
      }),
    move: (id: string, direction: -1 | 1) => run(() => mutations.move.mutateAsync({ rules, id, direction })),
  };
}
