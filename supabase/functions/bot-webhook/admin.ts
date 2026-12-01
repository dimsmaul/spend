// The daily cleanup, called by the database's own scheduled job.
import { BUCKET, service } from "../_shared/bot/db.ts";
import { reply } from "../_shared/gate.ts";
import type { BotDeps } from "./handler.ts";

export const KEEP_DAYS = 7;

/** Removes receipt photos older than a week, and old codes and message records. */
export async function cleanup(deps: BotDeps): Promise<Response> {
  const db = service(deps);
  const now = Date.now();
  const cutoffTime = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  const cutoffDay = cutoffTime.slice(0, 10);

  const list = async (prefix: string) => {
    const response = await db.must(`/storage/v1/object/list/${BUCKET}`, "POST", {
      prefix,
      limit: 1000,
    });
    return (await response.json()) as { name: string }[];
  };

  let removed = 0;
  for (const folder of await list("")) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(folder.name) || folder.name >= cutoffDay) continue;
    // A page holds 1000 files; repeat until the folder is empty.
    for (let files = await list(folder.name); files.length > 0; files = await list(folder.name)) {
      await db.must(`/storage/v1/object/${BUCKET}`, "DELETE", {
        prefixes: files.map((file) => `${folder.name}/${file.name}`),
      });
      removed += files.length;
      if (files.length < 1000) break;
    }
  }

  await db.must(`/rest/v1/bot_events?created_at=lt.${cutoffTime}`, "DELETE");
  await db.must(`/rest/v1/bot_codes?expires_at=lt.${new Date(now).toISOString()}`, "DELETE");
  return reply(200, { removed });
}
