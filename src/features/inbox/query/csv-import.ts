import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { fail } from "@/lib/api/atomic";
import { categoryFor, createMatcher, fetchCategoryRulesOrEmpty } from "@/features/categories";
import { markImported, type Statement } from "../import/csv-statement";

/**
 * Saves the money-out rows of a bank CSV as inbox drafts, skipping rows imported before (same date,
 * amount and description; counted, so two equal purchases stay two). One insert, so a failure never
 * leaves half a statement behind. Same rules as the mobile app's statement import.
 */
export async function importCsvStatement(
  statement: Statement,
  walletId: string,
  fileName: string,
  describe: (n: number) => string,
): Promise<{ added: number; skipped: number }> {
  if (!statement.rows.length) return { added: 0, skipped: 0 };
  // Repeats can only fall on the file's own dates, which keeps the read well under the row cap.
  const dates = statement.rows.map((row) => row.date).sort();
  const { data, error: readError } = await supabase
    .from("transaction_inbox")
    .select("date, description, amount")
    .eq("source", "BANK_CSV")
    .gte("date", dates[0])
    .lte("date", dates[dates.length - 1]);
  if (readError) fail(readError);
  const before = (data || []).map((row: any) => ({ ...row, amount: Number(row.amount) }));
  // A row without a description is named by its place in the file, so a re-import still matches it.
  const rows = statement.rows.map((row, i) => ({ ...row, description: row.description || describe(i + 1) }));
  const fresh = markImported(rows, before).filter((row) => !row.imported);

  if (fresh.length) {
    const matcher = createMatcher(await fetchCategoryRulesOrEmpty());
    const { error } = await supabase.from("transaction_inbox").insert(
      fresh.map((row) => ({
        source: "BANK_CSV",
        description: row.description,
        amount: row.amount,
        date: row.date,
        category: categoryFor(matcher, row.description) ?? "Lainnya",
        wallet_id: walletId,
        status: "PENDING",
        raw_data: { file: fileName },
      })),
    );
    if (error) fail(error);
  }
  return { added: fresh.length, skipped: statement.rows.length - fresh.length };
}

export function useImportCsvStatement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof importCsvStatement>) => importCsvStatement(...args),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["inbox"] }),
  });
}
