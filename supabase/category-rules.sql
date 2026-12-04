-- ==============================================================================
-- CATEGORY RULES: run once in the Supabase SQL Editor. Safe to run again.
--
-- A rule is a regex tested against a transaction's description; the first matching rule (lowest
-- position) picks the category. Used by the bank import, the manual form and, as extra context,
-- by the AI functions (receipt, advisor, bot-webhook).
--
-- Same open policy as the other money tables in supabase_schema.sql (the app is a personal one).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.category_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    -- As typed: GRAB|GOJEK (case-insensitive) or /GRAB|GOJEK/flags. The app checks it compiles.
    pattern TEXT NOT NULL CHECK (char_length(pattern) BETWEEN 1 AND 200),
    -- Priority across all categories: the lowest position that matches wins.
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_category_rules_position ON public.category_rules(position);
CREATE INDEX IF NOT EXISTS idx_category_rules_category_id ON public.category_rules(category_id);

ALTER TABLE public.category_rules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access for personal dev" ON public.category_rules;
CREATE POLICY "Public access for personal dev" ON public.category_rules FOR ALL USING (true) WITH CHECK (true);
