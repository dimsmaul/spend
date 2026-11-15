import React, { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/confirm-provider";
import { useDeleteCategory } from "../query/queries";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import { useCategories, useCreateCategory } from "@/features/categories";

interface BudgetCategoryPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
}

/** Pick which categories a budget covers; new categories can be added on the spot. */
export const BudgetCategoryPicker: React.FC<BudgetCategoryPickerProps> = ({ value, onChange }) => {
  const { t } = useI18n();
  const { data: categories = [] } = useCategories();
  const createCategory = useCreateCategory();
  const deleteCategory = useDeleteCategory();
  const confirm = useConfirm();
  const [name, setName] = useState("");

  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...value, id] : value.filter((v) => v !== id));

  const remove = async (id: string, categoryName: string) => {
    if (deleteCategory.isPending) return;
    if (!(await confirm(t("budget.deleteCategoryConfirm", { name: categoryName })))) return;
    try {
      await deleteCategory.mutateAsync(id);
      onChange(value.filter((v) => v !== id));
    } catch {
      /* the category stays in the list */
    }
  };

  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed || createCategory.isPending) return;
    try {
      const created = await createCategory.mutateAsync(trimmed);
      onChange([...value, created.id]);
      setName("");
    } catch {
      /* duplicate / network: the list stays as it is */
    }
  };

  return (
    <FieldSet>
      <FieldLegend variant="label">{t("budget.coveredCategories")}</FieldLegend>
      {categories.length === 0 && <FieldDescription>{t("budget.noCategories")}</FieldDescription>}
      <FieldGroup className="max-h-40 gap-3 overflow-y-auto rounded-md border p-3">
        {categories.map((c) => (
          <Field key={c.id} orientation="horizontal">
            <Checkbox
              id={`budget-category-${c.id}`}
              checked={value.includes(c.id)}
              onCheckedChange={(checked) => toggle(c.id, checked === true)}
            />
            <FieldLabel htmlFor={`budget-category-${c.id}`} className="font-normal">
              {c.name}
            </FieldLabel>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="ml-auto h-6 w-6 text-muted-foreground hover:text-destructive"
              disabled={deleteCategory.isPending && deleteCategory.variables === c.id}
              onClick={() => remove(c.id, c.name)}
              aria-label={t("budget.deleteCategoryAria", { name: c.name })}
            >
              {deleteCategory.isPending && deleteCategory.variables === c.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          </Field>
        ))}
      </FieldGroup>
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
          }}
          placeholder={t("budget.newCategoryPh")}
          autoComplete="off"
        />
        <Button type="button" variant="outline" size="icon" onClick={add} disabled={createCategory.isPending || !name.trim()}>
          {createCategory.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </Button>
      </div>
    </FieldSet>
  );
};
