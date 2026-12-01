// Supabase Edge Function entry point. All the logic is in handler.ts. Setup: see README.md.
import { createHandler } from "./handler.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};
declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

Deno.serve(
  createHandler({
    env: (name) => Deno.env.get(name),
    fetch,
    background: (work) => EdgeRuntime.waitUntil(work),
  }),
);
