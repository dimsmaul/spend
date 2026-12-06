-- ==============================================================================
-- Approves Inbox drafts in bulk, all or nothing. Called by the inbox-approve edge function.
-- Run once in the Supabase SQL Editor, BEFORE deploying inbox-approve. Safe to run again.
-- Needs multi-currency.sql first (it reads transactions.base_amount); run this again after it.
--
-- One call = one database transaction: if anything fails, nothing is recorded and the drafts
-- stay pending. Records what approving one draft in the app records: the transaction, the
-- wallet balance, and the spent amount of the budgets covering its category in its budget month.
-- Balances move by the amount (the wallet's currency); budgets by the base amount the
-- transactions_fx trigger works out for each new row.
--
-- p_periods maps a draft id to its budget month (YYYY-MM). The edge function works it out with
-- the cut-off setting (supabase/functions/_shared/cutoff-math.ts), so that logic lives in one
-- place. A draft missing from it uses its calendar month.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.approve_inbox_items(
    p_ids uuid[],
    p_fallback_wallet uuid DEFAULT NULL,
    p_periods jsonb DEFAULT '{}'::jsonb
)
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
    -- One statement: every step sees the drafts claimed in the first one.
    WITH taken AS (
        -- Only drafts still PENDING are taken, so a second tab or a double click posts nothing twice.
        UPDATE transaction_inbox
        SET status = 'APPROVED', posted_at = now()
        WHERE id = ANY (p_ids) AND status = 'PENDING'
        RETURNING id, amount, category, description, date, wallet_id, raw_data
    ),
    claimed AS (
        SELECT
            id,
            gen_random_uuid() AS tx_id,
            amount,
            COALESCE(NULLIF(category, ''), 'Lainnya') AS category,
            description,
            date,
            COALESCE(wallet_id, p_fallback_wallet) AS wallet_id,
            CASE WHEN raw_data->>'type' = 'INCOME' THEN 'INCOME' ELSE 'EXPENSE' END AS type,
            COALESCE(p_periods->>id::text, to_char(date, 'YYYY-MM')) AS period
        FROM taken
    ),
    posted AS (
        INSERT INTO transactions (id, type, amount, category, description, wallet_id, date)
        SELECT tx_id, type, amount, category, description, wallet_id, date FROM claimed
        RETURNING id, base_amount
    ),
    -- One change per wallet: the net of the batch. A draft without a wallet changes no balance.
    balances AS (
        UPDATE wallets w
        SET balance = w.balance + d.delta, updated_at = now()
        FROM (
            SELECT wallet_id, sum(CASE WHEN type = 'INCOME' THEN amount ELSE -amount END) AS delta
            FROM claimed
            WHERE wallet_id IS NOT NULL
            GROUP BY wallet_id
        ) d
        WHERE w.id = d.wallet_id AND d.delta <> 0
        RETURNING w.id
    ),
    -- Every budget of an expense's month that covers its category. Spent never goes below 0.
    spent AS (
        UPDATE budgets b
        SET spent_amount = GREATEST(0, b.spent_amount + d.delta), updated_at = now()
        FROM (
            SELECT bc.budget_id, sum(p.base_amount) AS delta
            FROM claimed c
            JOIN posted p ON p.id = c.tx_id
            JOIN categories cat ON cat.name = c.category
            JOIN budget_categories bc ON bc.category_id = cat.id
            JOIN budgets bu ON bu.id = bc.budget_id AND bu.period = c.period
            WHERE c.type = 'EXPENSE' AND p.base_amount <> 0
            GROUP BY bc.budget_id
        ) d
        WHERE b.id = d.budget_id
        RETURNING b.id
    )
    SELECT count(*)::integer FROM claimed;
$$;

-- Signed-in users only (Supabase grants anon separately from public).
REVOKE EXECUTE ON FUNCTION public.approve_inbox_items(uuid[], uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.approve_inbox_items(uuid[], uuid, jsonb) TO authenticated, service_role;
