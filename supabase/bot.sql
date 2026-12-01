-- ==============================================================================
-- CHAT BOTS: run this once in the Supabase SQL Editor. Safe to run again.
--
-- Unlike the other tables, these are CLOSED: row level security is on with no policy, so only the
-- server (service key) can read or write them. Do not add them to the open policy in
-- supabase_schema.sql: anyone with the public key could then link their own chat.
-- ==============================================================================

-- Which chat belongs to which app account.
CREATE TABLE IF NOT EXISTS public.bot_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('telegram', 'discord', 'whatsapp')),
    chat_id TEXT NOT NULL,
    label TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (platform, chat_id),
    UNIQUE (user_id, platform)
);

-- One-time linking codes. Only a hash is stored.
CREATE TABLE IF NOT EXISTS public.bot_codes (
    code_hash TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);

-- Messages already handled: stops a repeated delivery, and counts the daily limit.
CREATE TABLE IF NOT EXISTS public.bot_events (
    platform TEXT NOT NULL,
    event_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (platform, event_id)
);
CREATE INDEX IF NOT EXISTS idx_bot_events_user ON public.bot_events (user_id, created_at);

-- Bot settings entered from the app (the Telegram token), and the cleanup password.
CREATE TABLE IF NOT EXISTS public.bot_config (
    name TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Made up by the database, so nobody has to type or see it. Used by the daily cleanup job.
INSERT INTO public.bot_config (name, value)
VALUES ('admin', jsonb_build_object('secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
ON CONFLICT (name) DO NOTHING;

ALTER TABLE public.bot_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bot_config FROM anon, authenticated;
ALTER TABLE public.bot_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bot_links, public.bot_codes, public.bot_events FROM anon, authenticated;

-- Private bucket for receipt photos. No storage policy on purpose: only the server can reach it,
-- and the app gets short-lived signed links.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('receipts', 'receipts', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = 8388608,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

NOTIFY pgrst, 'reload schema';
