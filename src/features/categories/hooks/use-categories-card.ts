import { useState } from "react";
import { useConfirm } from "@/components/confirm-provider";
import { useDeleteCategory, useRenameCategory } from "@/features/budgets/query/queries";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useI18n } from "@/i18n/useI18n";
import { checkCategoryName, isLockedCategory } from "../query/categories";
import { useCategories, useCreateCategory } from "../query/queries";

/** Add, rename and delete categories (mobile's Categories screen). */
export function useCategoriesCard() {
  const { t } = useI18n();
  const confirm = useConfirm();
  const run = useSingleFlight();
  const { data: categories = [], isLoading } = useCategories();
  const create = useCreateCategory();
  const rename = useRenameCategory();
  const remove = useDeleteCategory();

  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = create.isPending || rename.isPending || remove.isPending;

  const attempt = (action: () => Promise<void>) =>
    run(async () => {
      setError(null);
      try {
        await action();
      } catch (err) {
        const key = err instanceof Error ? err.message : "";
        setError(key.startsWith("categories.") ? t(key) : t("common.somethingWrong"));
      }
    });

  const add = () =>
    attempt(async () => {
      await create.mutateAsync(checkCategoryName(newName, categories));
      setNewName("");
    });

  const startEdit = (id: string) => {
    setError(null);
    setEditingId(id);
    setEditName(categories.find((c) => c.id === id)?.name ?? "");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setError(null);
  };

  const saveEdit = () =>
    attempt(async () => {
      if (!editingId) return;
      await rename.mutateAsync({ id: editingId, name: editName });
      setEditingId(null);
    });

  const del = (id: string) =>
    attempt(async () => {
      const category = categories.find((c) => c.id === id);
      if (!category || isLockedCategory(category.name)) return;
      if (!(await confirm(t("budget.deleteCategoryConfirm", { name: category.name })))) return;
      await remove.mutateAsync(id);
    });

  return {
    categories,
    isLoading,
    busy,
    error,
    newName,
    setNewName,
    add,
    editingId,
    editName,
    setEditName,
    startEdit,
    cancelEdit,
    saveEdit,
    del,
    isLocked: isLockedCategory,
  };
}
