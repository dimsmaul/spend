// What the app asks of the bots: status, connect, disconnect and viewing a receipt photo.
// Deployed with JWT verification on. Kept free of Deno APIs so it can be tested anywhere.
import { connectUrl, PLATFORMS, type Platform } from "../_shared/bot/config.ts";
import { BUCKET, eq, service, sha256 } from "../_shared/bot/db.ts";
import { fail, preflight, reply, signedInUser, type Deps } from "../_shared/gate.ts";
import { isMember } from "../_shared/member.ts";
import { setUpDiscord } from "./discord-setup.ts";
import { setUpTelegram } from "./telegram-setup.ts";
import { setUpWhatsapp } from "./whatsapp-setup.ts";

const SETUP = { telegram: setUpTelegram, discord: setUpDiscord, whatsapp: setUpWhatsapp };
export const CODE_MINUTES = 10;
const PHOTO_PATH = /^\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** 32 characters, all allowed in a Telegram start link (its limit is 64). */
function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_");
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") return preflight();
    if (request.method !== "POST") return fail(405, "method_not_allowed");
    const user = await signedInUser(request, deps);
    if (!user) return fail(401, "not_signed_in");
    if (!(await isMember(deps, user))) return fail(403, "not_allowed");
    const input: any = await request.json().catch(() => null);

    try {
      const db = service(deps);

      if (input?.action === "status") {
        const response = await db.must(
          `/rest/v1/bot_links?select=platform,label&user_id=${eq(user.id)}`,
          "GET",
        );
        const links: { platform: string; label: string | null }[] = await response.json();
        // Only the names are read: no credential leaves the database for this.
        const configured: { name: string }[] = await (
          await db.must("/rest/v1/bot_config?select=name", "GET")
        ).json();
        return reply(200, {
          bots: PLATFORMS.map((platform) => {
            const link = links.find((row) => row.platform === platform);
            return {
              platform,
              available: configured.some((row) => row.name === platform),
              linked: !!link,
              label: link?.label ?? null,
            };
          }),
        });
      }

      if (input?.action === "photo") {
        if (!PHOTO_PATH.test(String(input.path ?? ""))) return fail(400, "invalid_input");
        const response = await db.json(`/storage/v1/object/sign/${BUCKET}/${input.path}`, "POST", {
          expiresIn: 300,
        });
        // Photos are deleted after a week.
        if (!response.ok) return fail(404, "photo_gone");
        const { signedURL } = await response.json();
        return reply(200, { url: `${db.url}/storage/v1${signedURL}` });
      }

      const platform = input?.platform as Platform;
      if (!PLATFORMS.includes(platform)) return fail(400, "invalid_input");

      if (input.action === "disconnect") {
        const mine = `platform=${eq(platform)}&user_id=${eq(user.id)}`;
        await db.must(`/rest/v1/bot_links?${mine}`, "DELETE");
        await db.must(`/rest/v1/bot_codes?${mine}`, "DELETE");
        return reply(200, { ok: true });
      }

      // "setup" saves the pasted values, then carries on like "connect" unless a step is left
      // for the platform's own dashboard.
      if (input.action === "setup") {
        const { problem, manual } = await SETUP[platform](deps, input.values);
        if (problem) return fail(400, problem);
        if (manual) return reply(200, { manual });
      }

      if (input.action === "connect" || input.action === "setup") {
        const code = newCode();
        const url = await connectUrl(deps, platform, code);
        if (!url) return fail(400, "not_configured");
        // Only the newest code of an account works.
        await db.must(`/rest/v1/bot_codes?platform=${eq(platform)}&user_id=${eq(user.id)}`, "DELETE");
        await db.must("/rest/v1/bot_codes", "POST", {
          code_hash: await sha256(code),
          user_id: user.id,
          platform,
          expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
        });
        return reply(200, { url });
      }

      return fail(400, "invalid_input");
    } catch (error) {
      console.error(String(error));
      return fail(500, "failed");
    }
  };
}
