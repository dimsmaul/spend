import { useEffect, useMemo, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { useCategoryRules } from "../query/queries";
import { categoryFor, createMatcher } from "../rules";

/**
 * Fills the form's `category` from the rules while the user types the `description`.
 * Once the user picks a category themselves it is left alone (until the description is cleared,
 * which starts a new entry). A category the rules chose is put back to the form's default when
 * the description stops matching.
 */
export function useCategorySuggestion(form: UseFormReturn<any>) {
  const { data: rules } = useCategoryRules();
  const matcher = useMemo(() => createMatcher(rules ?? []), [rules]);
  const picked = useRef(false);
  const suggested = useRef(false);

  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      // `type` is "change" only for what the user did; setValue (ours) has none.
      if (name === "category" && type === "change") picked.current = true;
      if (name === undefined) {
        // form.reset(): a new entry
        picked.current = false;
        suggested.current = false;
      }
      if (name !== "description") return;
      const description: string = values.description ?? "";
      if (!description.trim()) {
        picked.current = false;
        return;
      }
      if (picked.current) return;
      const category = categoryFor(matcher, description);
      if (category) {
        suggested.current = true;
        if (values.category !== category) form.setValue("category", category);
      } else if (suggested.current) {
        suggested.current = false;
        form.setValue("category", form.formState.defaultValues?.category);
      }
    });
    return () => subscription.unsubscribe();
  }, [form, matcher]);
}
