import { supabase } from "@/lib/supabase";
import type { AIAdvisorMessage } from "@/types";
import { fail } from "@/lib/api/atomic";

function mapMessage(m: any): AIAdvisorMessage {
  return { id: m.id, role: m.role as "user" | "model", text: m.text, created_at: m.created_at };
}

/** Id of the most recent advisor session, or null when none exists yet. */
async function latestSessionId(): Promise<string | null> {
  const { data, error } = await supabase
    .from("ai_advisor_sessions")
    .select("id")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail(error);
  return data?.id ?? null;
}

async function createSession(): Promise<string> {
  const { data, error } = await supabase.from("ai_advisor_sessions").insert({}).select("id").single();
  if (error) fail(error);
  return data.id;
}

export async function fetchAdvisorMessages(sessionId?: string): Promise<AIAdvisorMessage[]> {
  const id = sessionId || (await latestSessionId());
  if (!id) return [];

  const { data, error } = await supabase
    .from("ai_advisor_messages")
    .select("*")
    .eq("session_id", id)
    .order("created_at", { ascending: true });
  if (error) fail(error);
  return (data || []).map(mapMessage);
}

export async function saveAdvisorMessage(params: {
  role: "user" | "model";
  text: string;
  sessionId?: string;
}): Promise<AIAdvisorMessage> {
  const sessionId = params.sessionId || (await latestSessionId()) || (await createSession());
  const { data, error } = await supabase
    .from("ai_advisor_messages")
    .insert({ role: params.role, text: params.text, session_id: sessionId })
    .select()
    .single();
  if (error) fail(error);
  return mapMessage(data);
}
