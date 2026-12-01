// What the chat platforms call. Deployed WITHOUT JWT verification, because they have no login:
// every route below proves its caller itself, before anything else happens.
// Kept free of Deno APIs so it can be tested anywhere.
import { readConfig } from "../_shared/bot/config.ts";
import { fail, type Deps } from "../_shared/gate.ts";
import { cleanup } from "./admin.ts";
import { discord, discordCallback } from "./discord.ts";
import { telegram } from "./telegram.ts";
import { same } from "./verify.ts";
import { whatsapp, whatsappVerify } from "./whatsapp.ts";

export interface BotDeps extends Deps {
  /** Keeps working after the response is sent. */
  background: (work: Promise<unknown>) => void;
}

export function createHandler(deps: BotDeps) {
  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // The path starts with the function name.
    const route = url.pathname.replace(/^.*?\/bot-webhook/, "");

    try {
      if (request.method === "GET") {
        if (route === "/whatsapp") return await whatsappVerify(url, deps);
        // Proven by the one-time code in `state`.
        if (route === "/discord/callback") return await discordCallback(url, deps);
      }
      if (request.method === "POST") {
        if (route === "/telegram") return await telegram(request, deps);
        if (route === "/discord") return await discord(request, deps);
        if (route === "/whatsapp") return await whatsapp(request, deps);
        if (route === "/cleanup") {
          const given = request.headers.get("x-admin-secret");
          const admin = given ? await readConfig<{ secret: string }>(deps, "admin") : null;
          if (!same(given, admin?.secret)) return fail(401, "bad_signature");
          return await cleanup(deps);
        }
      }
      return fail(404, "not_found");
    } catch (error) {
      console.error(route, error instanceof Error ? error.name : "error");
      return fail(500, "failed");
    }
  };
}
