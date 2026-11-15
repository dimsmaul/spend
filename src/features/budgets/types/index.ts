export interface Budget {
  id: string;
  category: string;
  target_amount: number;
  spent_amount: number;
  period: string; // YYYY-MM
  color?: string;
  /** Categories this budget covers: an expense in any of them deducts it. */
  category_ids?: string[];
}
