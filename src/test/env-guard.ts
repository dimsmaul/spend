// Runs FIRST (see bunfig.toml preload), before any app module is loaded.
// Bun auto-loads .env, which holds the real Supabase project. Tests must never reach it,
// so every Supabase setting is overwritten with an unreachable URL and a dummy key.
// The only way to talk to a real database from tests is the explicit RUN_LIVE_DB_TESTS=1
// opt-in in the MCP suites, and those still use whatever you export in that shell.
if (process.env.RUN_LIVE_DB_TESTS !== "1") {
  const UNREACHABLE = "http://127.0.0.1:9";
  process.env.VITE_SUPABASE_URL = UNREACHABLE;
  process.env.SUPABASE_URL = UNREACHABLE;
  for (const key of [
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "VITE_SUPABASE_ANON_KEY",
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ]) {
    process.env[key] = "test-key";
  }
}
