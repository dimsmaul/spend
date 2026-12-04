-- ==============================================================================
-- BUDGGT / SPEND - SUPABASE DATABASE SCHEMA
-- Compatible with PostgreSQL 15+ / Supabase
-- Idempotent: safe to run more than once. Run the WHOLE file in the Supabase SQL Editor.
-- Contains NO sample data.
-- Then run, in this order: supabase/multi-currency.sql, supabase/inbox-approve.sql, and the bot
-- and score files if you use them. multi-currency.sql adds the currency columns, the rates table
-- and the trigger every transaction goes through.
-- ==============================================================================

-- 1. PROFILES (one row per Supabase Auth user; also the members list)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL DEFAULT 'User Budggt',
    email TEXT,
    phone TEXT,
    currency TEXT NOT NULL DEFAULT 'IDR',
    language TEXT NOT NULL DEFAULT 'ID',
    use_decimals BOOLEAN NOT NULL DEFAULT false,
    pin_enabled BOOLEAN NOT NULL DEFAULT false,
    pin_hash TEXT,
    budget_config JSONB DEFAULT '{}'::jsonb,
    theme TEXT DEFAULT 'zinc',
    dark_mode BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Members management (role, access status, invitation date)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';          -- 'admin' | 'member'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS access_status TEXT NOT NULL DEFAULT 'active'; -- 'active' | 'invited' | 'disabled'
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS invited_at TIMESTAMPTZ;

-- 2. WALLETS (Dompet / Rekening / E-Wallet / Cash)
CREATE TABLE IF NOT EXISTS public.wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'BANK', -- 'BANK' | 'E_WALLET' | 'CASH' | 'INVESTMENT'
    balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'IDR',
    icon TEXT,
    brand_code TEXT,
    position INTEGER DEFAULT 0,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    goal_ids TEXT[] DEFAULT '{}',
    account_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Columns added later (for databases created from an older version of this file)
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS account_number TEXT;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS goal_ids TEXT[] DEFAULT '{}';

-- 3. TRANSACTIONS (Pemasukan, Pengeluaran, Transfer)
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    to_wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    goal_id UUID,
    type TEXT NOT NULL DEFAULT 'EXPENSE', -- 'INCOME' | 'EXPENSE' | 'TRANSFER'
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'Lainnya',
    description TEXT NOT NULL DEFAULT '',
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    receipt_url TEXT,
    notes TEXT,            -- tags automatic transactions ("recurring:<rule id>")
    admin_fee NUMERIC(15, 2) DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS notes TEXT;

-- 4. BUDGETS (Target Anggaran Bulanan per Kategori)
CREATE TABLE IF NOT EXISTS public.budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    target_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    spent_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    period TEXT NOT NULL, -- e.g. '2026-11'
    color TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Categories a budget covers: an expense in any of them deducts the budget (same month).
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.budget_categories (
    budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    PRIMARY KEY (budget_id, category_id)
);
CREATE INDEX IF NOT EXISTS idx_budget_categories_category_id ON public.budget_categories(category_id);

-- Built-in categories (reference data, not samples); more can be added from the budget form.
INSERT INTO public.categories (name) VALUES
    ('Kuliner'), ('Belanja'), ('Transport'), ('Tagihan'), ('Hiburan'), ('Kesehatan'), ('Investasi'), ('Lainnya')
ON CONFLICT (name) DO NOTHING;

-- App-wide settings (key -> JSON). 'cutoff' decides which budget month a transaction date belongs to.
CREATE TABLE IF NOT EXISTS public.app_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. INVESTMENT HOLDINGS (Portofolio Saham, Crypto, Emas, Reksadana)
CREATE TABLE IF NOT EXISTS public.investment_holdings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'STOCK', -- 'STOCK' | 'CRYPTO' | 'GOLD' | 'MUTUAL_FUND' | 'DEPOSITO'
    units NUMERIC(18, 6) NOT NULL DEFAULT 0,
    avg_buy_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    current_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'IDR',
    last_synced_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. DEBTS (Utang & Piutang)
CREATE TABLE IF NOT EXISTS public.debts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL DEFAULT 'PAYABLE', -- 'PAYABLE' (Utang Saya) | 'RECEIVABLE' (Piutang Teman)
    person_name TEXT NOT NULL,
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    remaining_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    due_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'UNPAID', -- 'UNPAID' | 'PARTIALLY_PAID' | 'PAID'
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 7. DEBT PAYMENTS (Histori Cicilan / Pelunasan Utang)
CREATE TABLE IF NOT EXISTS public.debt_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    debt_id UUID NOT NULL REFERENCES public.debts(id) ON DELETE CASCADE,
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    amount NUMERIC(15, 2) NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. GOALS (Target Tabungan / Celengan Impian)
CREATE TABLE IF NOT EXISTS public.goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    target_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    current_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    deadline DATE,
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    icon TEXT,
    is_emergency_fund BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Wallet-goal multi-connection & transaction goal attribution
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'transactions_goal_id_fkey'
          AND table_name = 'transactions'
    ) THEN
        ALTER TABLE public.transactions
        ADD CONSTRAINT transactions_goal_id_fkey
        FOREIGN KEY (goal_id) REFERENCES public.goals(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_wallets_goal_ids ON public.wallets USING GIN (goal_ids);
CREATE INDEX IF NOT EXISTS idx_transactions_goal_id ON public.transactions(goal_id);

-- 9. GOAL TRANSACTIONS (Riwayat Setoran ke Goals)
CREATE TABLE IF NOT EXISTS public.goal_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    direction TEXT NOT NULL DEFAULT 'DEPOSIT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 10. RECURRING RULES (Langganan & Tagihan Berulang)
CREATE TABLE IF NOT EXISTS public.recurring_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    type TEXT NOT NULL DEFAULT 'EXPENSE',
    interval TEXT NOT NULL DEFAULT 'MONTHLY', -- 'WEEKLY' | 'MONTHLY' | 'YEARLY'
    next_due_date DATE NOT NULL,
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    category TEXT NOT NULL DEFAULT 'Tagihan',
    is_paused BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Recurring rules point at a category row (the text column stays as the display name).
ALTER TABLE public.recurring_rules ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL;
UPDATE public.recurring_rules r SET category_id = c.id FROM public.categories c WHERE r.category_id IS NULL AND c.name = r.category;

-- Recurring transfers (type 'TRANSFER'): money moves from wallet_id to to_wallet_id, plus an optional admin fee.
-- Same statements as supabase/recurring-transfers.sql.
ALTER TABLE public.recurring_rules ADD COLUMN IF NOT EXISTS to_wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL;
ALTER TABLE public.recurring_rules ADD COLUMN IF NOT EXISTS admin_fee NUMERIC(15, 2) NOT NULL DEFAULT 0;

-- 11. TRANSACTION INBOX (Staging Transaksi Scan Struk / CSV Bank Importer)
CREATE TABLE IF NOT EXISTS public.transaction_inbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    source TEXT NOT NULL DEFAULT 'RECEIPT', -- 'RECEIPT' | 'BANK_CSV' | 'RECURRING' | 'MANUAL'
    description TEXT NOT NULL,
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    category TEXT NOT NULL DEFAULT 'Lainnya',
    wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'PENDING', -- 'PENDING' | 'APPROVED' | 'DISCARDED'
    confidence_score NUMERIC(5, 2),
    raw_data JSONB,
    posted_at TIMESTAMPTZ,
    discarded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 12. AI ADVISOR SESSIONS & MESSAGES
CREATE TABLE IF NOT EXISTS public.ai_advisor_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT DEFAULT 'Konsultasi Keuangan',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.ai_advisor_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.ai_advisor_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user', -- 'user' | 'model'
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 13. FINANCIAL HEALTH SNAPSHOTS
CREATE TABLE IF NOT EXISTS public.financial_health_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    overall_score INTEGER NOT NULL DEFAULT 0,
    savings_rate_score INTEGER DEFAULT 0,
    debt_ratio_score INTEGER DEFAULT 0,
    emergency_fund_score INTEGER DEFAULT 0,
    recorded_at DATE NOT NULL DEFAULT CURRENT_DATE
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- WARNING: this policy is OPEN. Anyone holding the app's public (publishable) key can read
-- and write every row. It matches how the app behaves today (some sessions have no Supabase
-- JWT). Tighten it before storing data you care about.
-- ==============================================================================
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (
            'profiles', 'wallets', 'transactions', 'budgets', 'investment_holdings',
            'debts', 'debt_payments', 'goals', 'goal_transactions', 'recurring_rules',
            'transaction_inbox', 'ai_advisor_sessions', 'ai_advisor_messages',
            'financial_health_snapshots', 'categories', 'budget_categories', 'app_settings'
          )
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
        EXECUTE format('DROP POLICY IF EXISTS "Public access for personal dev" ON public.%I;', t);
        EXECUTE format('CREATE POLICY "Public access for personal dev" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t);
    END LOOP;
END $$;

-- ==============================================================================
-- STORAGE: public bucket for uploaded background pictures (Theme & background dialog)
-- Same open policy as the tables above: anyone with the public key can read, add and remove files.
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('backgrounds', 'backgrounds', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 5242880;

DROP POLICY IF EXISTS "Public access to backgrounds" ON storage.objects;
CREATE POLICY "Public access to backgrounds" ON storage.objects
    FOR ALL USING (bucket_id = 'backgrounds') WITH CHECK (bucket_id = 'backgrounds');

-- ==============================================================================
-- AUTOMATIC PROFILE CREATION FOR SUPABASE AUTH
-- Creates a profile row whenever a user signs up. The very first user becomes admin.
-- (No starter wallets and no sample data are created.)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
    INSERT INTO public.profiles (id, email, name, currency, role)
    VALUES (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
        'IDR',
        CASE WHEN EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') THEN 'member' ELSE 'admin' END
    )
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email, name = EXCLUDED.name;

    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- BACKFILL: accounts that already exist in Supabase Auth get a profile row now.
-- The oldest account becomes admin when there is no admin yet.
-- ==============================================================================
INSERT INTO public.profiles (id, email, name, currency, created_at)
SELECT u.id,
       u.email,
       coalesce(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)),
       'IDR',
       u.created_at
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles
SET role = 'admin'
WHERE id = (SELECT id FROM public.profiles ORDER BY created_at ASC LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin');

-- Make PostgREST (the Supabase API) see the new tables and columns immediately.
NOTIFY pgrst, 'reload schema';
