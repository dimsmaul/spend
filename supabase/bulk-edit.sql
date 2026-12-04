-- ==============================================================================
-- Bulk edit of transactions, all or nothing. Called by the app (applyBulkEdit in
-- src/features/transactions/query/bulk-edit.ts) after the user confirmed a preview.
-- Run once in the Supabase SQL Editor, AFTER multi-currency.sql. Safe to run again.
--
-- One call = one database transaction: if any row fails, nothing is kept. Per row it does what
-- updateTransaction / deleteTransaction do in the app:
--   * wallets: the old row's effect is reversed and the new row's applied (walletDeltas):
--     INCOME credits wallet_id, EXPENSE debits it, TRANSFER debits wallet_id by amount + admin_fee
--     and credits to_wallet_id by to_amount (or amount);
--   * goals: an EXPENSE linked to a goal counts its base_amount toward it (calculateGoalContribution);
--   * the transactions_fx trigger still refuses a move to a wallet in another currency
--     (transactions.errors.walletCurrencyChange) or a cross-currency transfer without to_amount,
--     which rolls the whole call back.
-- Budget spend is not written: the app computes it from the transactions on every read.
--
-- p_changes: a JSON array, applied in order, each one of
--   {"id": "<uuid>", "op": "delete"}
--   {"id": "<uuid>", "op": "update", "set": {"type", "category", "description", "date",
--                                            "wallet_id", "to_wallet_id", "admin_fee", "goal_id"}}
-- (any subset of "set"; a key that is present is written, null included). Only an EXPENSE keeps a
-- goal and only a TRANSFER keeps to_wallet_id / admin_fee, as in updateTransaction.
-- On failure the error message is the cause (often an i18n key) and DETAIL is the failing row's id.
-- Returns the number of rows changed.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.bulk_edit_transactions(p_changes jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    c jsonb;
    s jsonb;
    tx_id uuid;
    o transactions%ROWTYPE;
    n transactions%ROWTYPE;
    new_type text;
    new_wallet uuid;
    new_to_wallet uuid;
    done integer := 0;
BEGIN
    IF jsonb_typeof(p_changes) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'transactions.bulk.errors.invalidChanges';
    END IF;

    FOR c IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
        tx_id := (c->>'id')::uuid;
        BEGIN
            SELECT * INTO o FROM transactions WHERE id = tx_id FOR UPDATE;
            IF NOT FOUND THEN RAISE EXCEPTION 'transactions.bulk.errors.notFound'; END IF;

            IF c->>'op' = 'delete' THEN
                DELETE FROM transactions WHERE id = tx_id;
                n := NULL;
            ELSIF c->>'op' = 'update' THEN
                s := coalesce(c->'set', '{}'::jsonb);
                new_type := CASE WHEN s ? 'type' THEN s->>'type' ELSE o.type END;
                IF new_type IS NULL OR new_type NOT IN ('INCOME', 'EXPENSE', 'TRANSFER') THEN
                    RAISE EXCEPTION 'transactions.bulk.errors.invalidType';
                END IF;
                new_wallet := CASE WHEN s ? 'wallet_id' THEN (s->>'wallet_id')::uuid ELSE o.wallet_id END;
                new_to_wallet := CASE
                    WHEN new_type <> 'TRANSFER' THEN NULL
                    WHEN s ? 'to_wallet_id' THEN (s->>'to_wallet_id')::uuid
                    ELSE o.to_wallet_id END;
                IF new_type = 'TRANSFER' THEN
                    IF new_wallet IS NULL OR new_to_wallet IS NULL THEN
                        RAISE EXCEPTION 'transactions.errors.transferWalletRequired';
                    END IF;
                    IF new_wallet = new_to_wallet THEN RAISE EXCEPTION 'wallets.errors.sameWallet'; END IF;
                END IF;

                UPDATE transactions SET
                    type = new_type,
                    category = CASE WHEN s ? 'category' THEN s->>'category' ELSE category END,
                    description = CASE WHEN s ? 'description' THEN s->>'description' ELSE description END,
                    date = CASE WHEN s ? 'date' THEN (s->>'date')::date ELSE date END,
                    wallet_id = new_wallet,
                    to_wallet_id = new_to_wallet,
                    admin_fee = CASE
                        WHEN new_type <> 'TRANSFER' THEN 0
                        WHEN s ? 'admin_fee' THEN greatest(0, coalesce((s->>'admin_fee')::numeric, 0))
                        ELSE coalesce(admin_fee, 0) END,
                    goal_id = CASE
                        WHEN new_type <> 'EXPENSE' THEN NULL
                        WHEN s ? 'goal_id' THEN (s->>'goal_id')::uuid
                        ELSE goal_id END,
                    updated_at = now()
                WHERE id = tx_id
                RETURNING * INTO n;
            ELSE
                RAISE EXCEPTION 'transactions.bulk.errors.invalidChanges';
            END IF;

            -- Wallets: new effect minus old effect, one update per wallet.
            UPDATE wallets w
            SET balance = w.balance + d.delta, updated_at = now()
            FROM (
                SELECT wid, sum(delta) AS delta
                FROM (VALUES
                    (o.wallet_id, -CASE o.type WHEN 'INCOME' THEN o.amount WHEN 'EXPENSE' THEN -o.amount
                                     ELSE -(o.amount + coalesce(o.admin_fee, 0)) END),
                    (o.to_wallet_id, -CASE WHEN o.type = 'TRANSFER' THEN coalesce(o.to_amount, o.amount) ELSE 0 END),
                    (n.wallet_id, CASE n.type WHEN 'INCOME' THEN n.amount WHEN 'EXPENSE' THEN -n.amount
                                     WHEN 'TRANSFER' THEN -(n.amount + coalesce(n.admin_fee, 0)) ELSE 0 END),
                    (n.to_wallet_id, CASE WHEN n.type = 'TRANSFER' THEN coalesce(n.to_amount, n.amount) ELSE 0 END)
                ) AS x(wid, delta)
                WHERE wid IS NOT NULL
                GROUP BY wid
            ) d
            WHERE w.id = d.wid AND d.delta <> 0;

            -- Goals: an expense counts its base amount toward its goal (a goal that is gone is skipped).
            UPDATE goals g
            SET current_amount = g.current_amount + d.delta, updated_at = now()
            FROM (
                SELECT gid, sum(delta) AS delta
                FROM (VALUES
                    (o.goal_id, CASE WHEN o.type = 'EXPENSE' THEN -greatest(0, coalesce(o.base_amount, o.amount)) ELSE 0 END),
                    (n.goal_id, CASE WHEN n.type = 'EXPENSE' THEN greatest(0, coalesce(n.base_amount, n.amount)) ELSE 0 END)
                ) AS x(gid, delta)
                WHERE gid IS NOT NULL
                GROUP BY gid
            ) d
            WHERE g.id = d.gid AND d.delta <> 0;
        EXCEPTION WHEN OTHERS THEN
            -- Re-raised: the whole call rolls back. DETAIL says which row.
            RAISE EXCEPTION USING ERRCODE = SQLSTATE, MESSAGE = SQLERRM, DETAIL = coalesce(tx_id::text, '');
        END;
        done := done + 1;
    END LOOP;
    RETURN done;
END;
$$;

-- Signed-in users only (Supabase grants anon separately from public).
REVOKE EXECUTE ON FUNCTION public.bulk_edit_transactions(jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bulk_edit_transactions(jsonb) TO authenticated, service_role;
