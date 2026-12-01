// The monthly scores, read and made through the `score` Edge Function.
import { supabase } from "@/lib/supabase";

export interface MonthlyScore {
  period: string;
  score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  created_at?: string;
}

/** Server error codes that have their own wording. */
const KNOWN = ["not_signed_in", "not_allowed", "not_configured", "no_credit", "rate_limited", "bad_answer"];

/** A failure is thrown as a `reports.scoreErrors.<code>` translation key. */
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("score", { body });
  if (error) {
    const response = (error as { context?: Response }).context;
    // A function that is not deployed yet answers 404.
    if (response?.status === 404) throw new Error("reports.scoreErrors.not_deployed");
    const answer = await response?.json?.().catch(() => null);
    throw new Error(`reports.scoreErrors.${KNOWN.includes(answer?.error) ? answer.error : "failed"}`);
  }
  return data;
}

export async function fetchScores(): Promise<MonthlyScore[]> {
  const data = await call({ action: "list" });
  if (!Array.isArray(data?.scores)) throw new Error("reports.scoreErrors.failed");
  return data.scores;
}

export async function generateScore(period: string, facts: object, locale: string): Promise<MonthlyScore> {
  const data = await call({ action: "generate", period, facts, locale });
  if (typeof data?.score?.score !== "number") throw new Error("reports.scoreErrors.failed");
  return data.score;
}
