-- ==============================================================================
-- MONTHLY FINANCIAL SCORE: run this once in the Supabase SQL Editor. Safe to run again.
--
-- Like the bot tables this one is CLOSED: row level security is on with no policy, so only the
-- `score` Edge Function (service key) can read or write it. Do not add it to the open policy in
-- supabase_schema.sql.
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.financial_scores (
    -- Budget month, YYYY-MM. One score per month.
    period TEXT PRIMARY KEY CHECK (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    summary TEXT NOT NULL,
    strengths JSONB NOT NULL DEFAULT '[]',
    improvements JSONB NOT NULL DEFAULT '[]',
    -- The figures the score was based on.
    facts JSONB NOT NULL,
    model TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.financial_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financial_scores FROM anon, authenticated;
