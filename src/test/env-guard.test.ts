import { describe, it, expect } from "bun:test";
import { supabase } from "@/lib/supabase";

// Regression guard: with the test preload, nothing may be able to reach the real Supabase project.
// (Skipped only when RUN_LIVE_DB_TESTS=1 is set on purpose.)
const guarded = process.env.RUN_LIVE_DB_TESTS !== "1";

describe.skipIf(!guarded)("test env guard", () => {
  it("the app's supabase client points at the unreachable guard URL, not a real project", () => {
    const url = (supabase as unknown as { supabaseUrl: string }).supabaseUrl;
    expect(url.includes("supabase.co")).toBe(false);
    expect(url).toBe("http://127.0.0.1:9");
  });

  it("process.env cannot hand a real project URL to other clients (MCP client)", () => {
    expect(String(process.env.SUPABASE_URL).includes("supabase.co")).toBe(false);
    expect(String(process.env.VITE_SUPABASE_URL).includes("supabase.co")).toBe(false);
  });
});
