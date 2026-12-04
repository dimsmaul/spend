-- ==============================================================================
-- Multi-currency, version 1. Run once in the Supabase SQL Editor, AFTER supabase_schema.sql and
-- inbox-approve.sql, and BEFORE deploying the app version that reads these columns.
-- Safe to run again. Everything runs in one database transaction: all or nothing.
--
-- Check first: SELECT currency, count(*) FROM wallets GROUP BY 1;
-- Every wallet should be in the base currency (IDR). Until now the app wrote IDR for every wallet
-- and treated every amount as rupiah, so a wallet showing another code holds rupiah amounts: set it
-- back first (UPDATE wallets SET currency = 'IDR' WHERE currency <> 'IDR';), or this stops with
-- transactions.errors.noRate, as no rates exist yet.
--
-- Each wallet has a currency (wallets.currency). Every transaction keeps its amount in its
-- wallet's currency and, filled by a trigger:
--   currency     the wallet's currency
--   fx_rate      base-currency units per one unit of `currency`; 1 for the base currency
--   base_amount  round(amount * fx_rate, 2): what totals, budgets, goals and reports add up
--   to_amount    a transfer between wallets of different currencies: the amount received, in
--                the receiving wallet's currency. NULL when both wallets share a currency.
-- The base currency is app_settings key 'currency' ({"base": "IDR"}); IDR when nothing is saved.
-- Daily rates are written by the fx-rates edge function (see supabase/fx-rates-cron.sql).
-- Errors raised here are app translation keys, so the app can show them as they are.
-- ==============================================================================
BEGIN;

-- 1. Daily rates: base-currency units per one unit of `currency`, one row per day the source
--    published a rate (none on weekends and holidays).
CREATE TABLE IF NOT EXISTS public.exchange_rates (
    base TEXT NOT NULL,
    currency TEXT NOT NULL,
    date DATE NOT NULL,
    rate NUMERIC NOT NULL CHECK (rate > 0),
    source TEXT NOT NULL DEFAULT 'BI',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (base, currency, date)
);
-- Everyone may read; only the fx-rates function (service key, which bypasses RLS) writes.
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Read rates" ON public.exchange_rates;
CREATE POLICY "Read rates" ON public.exchange_rates FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.base_currency()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT coalesce((SELECT value->>'base' FROM app_settings WHERE key = 'currency'), 'IDR');
$$;

-- The latest rate of each currency against the current base: balances are converted with it,
-- and a wallet may only be given a currency listed here.
CREATE OR REPLACE VIEW public.latest_exchange_rates WITH (security_invoker = true) AS
SELECT DISTINCT ON (currency) currency, rate, date
FROM public.exchange_rates
WHERE base = public.base_currency()
ORDER BY currency, date DESC;

-- Base units per one unit of p_currency on p_date: the latest rate on or before that day.
-- 1 for the base currency. NULL when no rate is known that early.
CREATE OR REPLACE FUNCTION public.fx_rate_on(p_currency text, p_date date)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    SELECT CASE WHEN p_currency = base_currency() THEN 1 ELSE (
        SELECT rate FROM exchange_rates
        WHERE base = base_currency() AND currency = p_currency AND date <= p_date
        ORDER BY date DESC
        LIMIT 1
    ) END;
$$;

-- 2. The new transaction columns.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS currency TEXT;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS fx_rate NUMERIC CHECK (fx_rate > 0);
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS base_amount NUMERIC(15, 2);
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS to_amount NUMERIC(15, 2) CHECK (to_amount > 0);

-- 3. Every writer (the app, inbox approve, the bot, the advisor, SQL) goes through this.
CREATE OR REPLACE FUNCTION public.transactions_fx()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    base text := base_currency();
    cur text := (SELECT currency FROM wallets WHERE id = NEW.wallet_id);
    to_cur text := (SELECT currency FROM wallets WHERE id = NEW.to_wallet_id);
BEGIN
    -- No wallet (none chosen, or the wallet row was deleted): a new row takes the base currency,
    -- an existing row keeps what it was saved with.
    IF cur IS NULL THEN
        cur := CASE WHEN TG_OP = 'UPDATE' THEN coalesce(OLD.currency, base) ELSE base END;
    END IF;
    -- The amount is in the wallet's currency, so it cannot move to a wallet in another one.
    IF TG_OP = 'UPDATE' AND OLD.currency IS NOT NULL AND cur <> OLD.currency THEN
        RAISE EXCEPTION 'transactions.errors.walletCurrencyChange';
    END IF;
    NEW.currency := cur;

    IF cur = base THEN
        NEW.fx_rate := 1;
    ELSIF TG_OP = 'UPDATE' AND NEW.date IS DISTINCT FROM OLD.date
          AND NEW.fx_rate IS NOT DISTINCT FROM OLD.fx_rate THEN
        -- A new date takes that day's rate, unless the same update sets a rate of its own.
        NEW.fx_rate := fx_rate_on(cur, NEW.date);
    ELSIF NEW.fx_rate IS NULL THEN
        NEW.fx_rate := fx_rate_on(cur, NEW.date);
    END IF;
    IF NEW.fx_rate IS NULL THEN
        RAISE EXCEPTION 'transactions.errors.noRate' USING DETAIL = format('%s on %s', cur, NEW.date);
    END IF;
    NEW.base_amount := round(NEW.amount * NEW.fx_rate, 2);

    IF NEW.type <> 'TRANSFER' OR to_cur IS NULL OR to_cur = cur THEN
        NEW.to_amount := NULL;
    ELSIF NEW.to_amount IS NULL THEN
        RAISE EXCEPTION 'transactions.errors.toAmountRequired';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS transactions_fx ON public.transactions;
CREATE TRIGGER transactions_fx
    BEFORE INSERT OR UPDATE ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.transactions_fx();

-- 4. Existing rows: the trigger fills them in (a NULL rate means "look it up"). Rows of wallets
--    in the base currency get rate 1. A wallet in another currency with rows stops this with
--    transactions.errors.noRate and nothing is kept: see the check at the top of this file.
UPDATE public.transactions SET fx_rate = NULL WHERE base_amount IS NULL;

ALTER TABLE public.transactions ALTER COLUMN currency SET NOT NULL;
ALTER TABLE public.transactions ALTER COLUMN fx_rate SET NOT NULL;
ALTER TABLE public.transactions ALTER COLUMN base_amount SET NOT NULL;

-- 5. A wallet's currency is fixed once any transaction uses the wallet.
CREATE OR REPLACE FUNCTION public.wallets_currency_lock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.currency IS DISTINCT FROM OLD.currency AND EXISTS (
        SELECT 1 FROM transactions WHERE wallet_id = OLD.id OR to_wallet_id = OLD.id
    ) THEN
        RAISE EXCEPTION 'wallets.errors.currencyLocked';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wallets_currency_lock ON public.wallets;
CREATE TRIGGER wallets_currency_lock
    BEFORE UPDATE OF currency ON public.wallets
    FOR EACH ROW EXECUTE FUNCTION public.wallets_currency_lock();

COMMIT;
