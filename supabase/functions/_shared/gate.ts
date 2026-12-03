// What every AI function shares: who may call it, and how it talks to the AI provider.
// API keys only exist here. Kept free of Deno APIs so it can be tested anywhere.
import { askAnthropic, type AnthropicClient } from "./anthropic.ts";
import { resolveAi, type Ai } from "./ai.ts";

export { DEFAULT_MODEL } from "./ai.ts";

export interface Deps {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
  /** Builds the official Anthropic SDK client; `index.ts` supplies it. */
  anthropic?: (apiKey: string) => AnthropicClient;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

/** Errors are short codes; the app translates them. */
export const fail = (status: number, error: string) => reply(status, { error });

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export interface SignedInUser {
  id: string;
  email: string;
  created_at?: string;
  /** Present on accounts created by an invitation; written by the server only. */
  invited_at?: string;
}

/** The signed-in user, as confirmed by Supabase Auth, with a lowercase email; null otherwise. */
export async function signedInUser(request: Request, { env, fetch }: Deps): Promise<SignedInUser | null> {
  const authorization = request.headers.get("authorization");
  const apikey = request.headers.get("apikey") ?? env("SUPABASE_ANON_KEY");
  const url = env("SUPABASE_URL");
  if (!authorization || !apikey || !url) return null;
  const response = await fetch(`${url}/auth/v1/user`, { headers: { authorization, apikey } });
  if (!response.ok) return null;
  const user = await response.json();
  // An unconfirmed address proves nothing about who owns it.
  const confirmed = user?.email_confirmed_at ?? user?.confirmed_at;
  return confirmed && typeof user.email === "string"
    ? { ...user, email: user.email.toLowerCase() }
    : null;
}

/** A comma-separated list of emails from a secret, lowercased. */
export const emailList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

/**
 * Wraps a function so that only an allowed, signed-in user reaches it. `run` gets the request
 * body and the AI provider to use.
 */
export function createGate(
  deps: Deps,
  run: (body: any, ai: Ai) => Promise<Response>,
) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();
    if (request.method !== "POST") return fail(405, "method_not_allowed");

    const user = await signedInUser(request, deps);
    if (!user) return fail(401, "not_signed_in");
    // The allow-list lives in a secret, not in a table: the tables are open to the public key.
    // Without a list nobody is allowed, so a forgotten setting never opens the key to everyone.
    const allowed = emailList(deps.env("ADVISOR_ALLOWED_EMAILS"));
    if (!allowed.includes(user.email)) return fail(403, "not_allowed");

    let ai: Ai | null;
    try {
      ai = await resolveAi(deps);
    } catch {
      // Not knowing which provider was chosen, nothing is sent to either.
      return fail(500, "failed");
    }
    if (!ai) return fail(500, "not_configured");

    return run(await request.json().catch(() => null), ai);
  };
}

export interface ModelMessage {
  role: string;
  /** Text, or a list of parts when it carries a picture. */
  content: unknown;
}

export interface ModelOptions {
  max_tokens: number;
  /** OpenRouter only: Claude Haiku 5.5 rejects sampling settings. */
  temperature?: number;
  /** Anthropic only: how hard the model thinks. */
  effort?: "low" | "medium" | "high";
}

const hasPicture = (messages: ModelMessage[]) =>
  messages.some((m) => Array.isArray(m.content) && m.content.some((part: any) => part?.type === "image_url"));

/** One model call. Returns the answer text, or the response to send back instead. */
export async function askModel(
  deps: Deps,
  ai: Ai,
  messages: ModelMessage[],
  { effort, ...options }: ModelOptions,
): Promise<string | Response> {
  if (ai.provider === "anthropic") return askAnthropic(deps, ai, messages, effort);

  let upstream: Response;
  try {
    upstream = await deps.fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${ai.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: ai.model,
        messages,
        ...options,
        // Financial records: only providers that do not collect user data.
        provider: { data_collection: "deny" },
      }),
    });
  } catch {
    return fail(502, "provider_unreachable");
  }

  if (!upstream.ok) {
    // The provider's own message goes to the function log only: it may repeat the request.
    console.error(`OpenRouter ${upstream.status}`);
    // A model without vision gets no endpoint: "No endpoints found that support image input" (404).
    if (upstream.status === 404 && hasPicture(messages) && /image/i.test(await upstream.text().catch(() => ""))) {
      return fail(400, "images_unsupported");
    }
    if (upstream.status === 402) return fail(502, "no_credit");
    if (upstream.status === 429) return fail(429, "rate_limited");
    return fail(502, "provider_error");
  }

  const result = await upstream.json().catch(() => null);
  const text = result?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) return fail(502, "empty_answer");
  return text.trim();
}
