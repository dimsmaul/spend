// The Anthropic side of a model call, through the official SDK.
import type { Ai } from "./ai.ts";
import { fail, type Deps, type ModelMessage } from "./gate.ts";

/** The parts of the SDK client used here. */
export interface AnthropicClient {
  messages: { create(body: any): PromiseLike<any> };
  models: { retrieve(model: string): PromiseLike<unknown> };
}

/** A ceiling, not a target. Thinking counts against it, so it is well above an answer. */
const MAX_TOKENS = 16_000;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/s;

/** Pictures arrive as data addresses; Anthropic wants the type and the data apart. */
function toContent(content: unknown): unknown {
  if (!Array.isArray(content)) return content;
  return content.map((part: any) => {
    const picture = DATA_URL.exec(part?.image_url?.url ?? "");
    return picture
      ? { type: "image", source: { type: "base64", media_type: picture[1], data: picture[2] } }
      : part;
  });
}

/** One model call. Returns the answer text, or the response to send back instead. */
export async function askAnthropic(
  deps: Deps,
  ai: Ai,
  messages: ModelMessage[],
  effort?: "low" | "medium" | "high",
): Promise<string | Response> {
  if (!deps.anthropic) return fail(500, "not_configured");

  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const turns = messages.filter((m) => m.role !== "system");
  // A conversation has to open with the user.
  while (turns.length && turns[0].role !== "user") turns.shift();

  let message: any;
  try {
    // No temperature or other sampling settings: this model rejects them.
    message = await deps.anthropic(ai.key).messages.create({
      model: ai.model,
      max_tokens: MAX_TOKENS,
      system,
      messages: turns.map((m) => ({ role: m.role, content: toContent(m.content) })),
      ...(effort ? { output_config: { effort } } : {}),
    });
  } catch (error) {
    // The SDK puts the HTTP status on its errors; a connection problem has none.
    const status = (error as { status?: number }).status;
    // Only the status is logged: the error text may repeat the request.
    console.error(`Anthropic ${status ?? "unreachable"}`);
    if (!status) return fail(502, "provider_unreachable");
    if (status === 402) return fail(502, "no_credit");
    if (status === 429) return fail(429, "rate_limited");
    return fail(502, "provider_error");
  }

  // The answer may open with thinking blocks, so blocks are picked by type. A refusal is no answer.
  const text = message?.stop_reason === "refusal" ? "" : (message?.content ?? [])
    .filter((block: any) => block.type === "text")
    .map((block: any) => block.text)
    .join("")
    .trim();
  return text || fail(502, "empty_answer");
}
