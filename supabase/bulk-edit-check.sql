-- ==============================================================================
-- Checks bulk_edit_transactions (bulk-edit.sql) against the real tables, then undoes everything.
-- Paste into the Supabase SQL Editor after running bulk-edit.sql. It always ends in an error on
-- purpose, which rolls back every row it made:
--   "CHECK PASSED ..."  = all good, nothing kept
--   "CHECK FAILED: ..." = something is wrong, nothing kept
-- Made-up wallets, goal, rate and transactions only; random names so nothing real matches.
-- ==============================================================================
DO $check$
DECLARE
    tag text := 'zz-check-' || substr(md5(random()::text), 1, 8);
    base text := base_currency();
    w1 uuid; w2 uuid; wx uuid; g uuid;
    e1 uuid; e2 uuid; i1 uuid; t1 uuid; x1 uuid; d1 uuid;
    n integer;
    err text;
    det text;
    refused boolean;
BEGIN
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-w1', 1000, base) RETURNING id INTO w1;
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-w2', 0, base) RETURNING id INTO w2;
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-xts', 0, 'XTS') RETURNING id INTO wx;
    INSERT INTO exchange_rates (base, currency, date, rate) VALUES (base, 'XTS', '2026-11-01', 10);
    INSERT INTO goals (name, target_amount, current_amount, wallet_id) VALUES (tag, 10000, 500, w1) RETURNING id INTO g;

    -- Rows are inserted directly, so balances and the goal are set by hand to what the app would have.
    INSERT INTO transactions (type, amount, category, description, wallet_id, date, goal_id)
        VALUES ('EXPENSE', 100, 'A', tag, w1, '2026-11-10', g) RETURNING id INTO e1;
    INSERT INTO transactions (type, amount, category, description, wallet_id, date)
        VALUES ('EXPENSE', 200, 'A', tag, w1, '2026-11-10') RETURNING id INTO e2;
    INSERT INTO transactions (type, amount, category, description, wallet_id, date)
        VALUES ('INCOME', 200, 'B', tag, w2, '2026-11-11') RETURNING id INTO i1;
    INSERT INTO transactions (type, amount, category, description, wallet_id, to_wallet_id, admin_fee, date)
        VALUES ('TRANSFER', 50, 'T', tag, w1, w2, 5, '2026-11-12') RETURNING id INTO t1;
    INSERT INTO transactions (type, amount, category, description, wallet_id, date)
        VALUES ('EXPENSE', 3, 'X', tag, wx, '2026-11-12') RETURNING id INTO x1;
    INSERT INTO transactions (type, amount, category, description, wallet_id, date)
        VALUES ('EXPENSE', 40, 'D', tag, w2, '2026-11-12') RETURNING id INTO d1;

    -- 1. One batch, as a signed-in user:
    --    e1 moves to w2 and becomes income (its goal link goes);
    --    e2 + i1 merge into one transfer w1 -> w2 (e2 converted, i1 deleted: no balance change);
    --    t1 gets a new date and description; d1 is deleted.
    PERFORM set_config('role', 'authenticated', true);
    n := bulk_edit_transactions(jsonb_build_array(
        jsonb_build_object('id', e1, 'op', 'update', 'set', jsonb_build_object('wallet_id', w2, 'type', 'INCOME', 'category', 'Z')),
        jsonb_build_object('id', e2, 'op', 'update', 'set', jsonb_build_object('type', 'TRANSFER', 'to_wallet_id', w2, 'admin_fee', 0)),
        jsonb_build_object('id', i1, 'op', 'delete'),
        jsonb_build_object('id', t1, 'op', 'update', 'set', jsonb_build_object('date', '2026-11-15', 'description', tag || '-moved')),
        jsonb_build_object('id', d1, 'op', 'delete')
    ));
    RESET ROLE;
    IF n <> 5 THEN RAISE EXCEPTION 'CHECK FAILED: changed % rows, expected 5', n; END IF;
    -- w1: +100 (e1 no longer debits it). w2: +100 (e1 income) - 200 (i1 gone) + 200 (e2 transfer in) + 40 (d1 gone).
    IF (SELECT balance FROM wallets WHERE id = w1) <> 1100 THEN
        RAISE EXCEPTION 'CHECK FAILED: wallet 1 is %, expected 1100', (SELECT balance FROM wallets WHERE id = w1);
    END IF;
    IF (SELECT balance FROM wallets WHERE id = w2) <> 140 THEN
        RAISE EXCEPTION 'CHECK FAILED: wallet 2 is %, expected 140', (SELECT balance FROM wallets WHERE id = w2);
    END IF;
    IF (SELECT current_amount FROM goals WHERE id = g) <> 400 THEN
        RAISE EXCEPTION 'CHECK FAILED: goal is %, expected 400', (SELECT current_amount FROM goals WHERE id = g);
    END IF;
    IF (SELECT goal_id FROM transactions WHERE id = e1) IS NOT NULL OR (SELECT category FROM transactions WHERE id = e1) <> 'Z' THEN
        RAISE EXCEPTION 'CHECK FAILED: e1 kept its goal or lost its category';
    END IF;
    IF (SELECT type FROM transactions WHERE id = e2) <> 'TRANSFER' OR (SELECT to_wallet_id FROM transactions WHERE id = e2) <> w2 THEN
        RAISE EXCEPTION 'CHECK FAILED: e2 is not a transfer to wallet 2';
    END IF;
    IF EXISTS (SELECT 1 FROM transactions WHERE id IN (i1, d1)) THEN
        RAISE EXCEPTION 'CHECK FAILED: a deleted row is still there';
    END IF;
    IF (SELECT date FROM transactions WHERE id = t1) <> '2026-11-15' OR (SELECT admin_fee FROM transactions WHERE id = t1) <> 5 THEN
        RAISE EXCEPTION 'CHECK FAILED: t1 date not changed or its fee lost';
    END IF;

    -- 2. All or nothing: the second change moves x1 to a wallet in another currency, so the
    --    first change (e1 back to w1) must not be kept either.
    err := NULL;
    BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM bulk_edit_transactions(jsonb_build_array(
            jsonb_build_object('id', e1, 'op', 'update', 'set', jsonb_build_object('wallet_id', w1)),
            jsonb_build_object('id', x1, 'op', 'update', 'set', jsonb_build_object('wallet_id', w1))
        ));
    EXCEPTION WHEN raise_exception THEN
        GET STACKED DIAGNOSTICS err = MESSAGE_TEXT, det = PG_EXCEPTION_DETAIL;
    END;
    RESET ROLE;
    IF err IS DISTINCT FROM 'transactions.errors.walletCurrencyChange' OR det IS DISTINCT FROM x1::text THEN
        RAISE EXCEPTION 'CHECK FAILED: cross-currency move gave % / %', coalesce(err, 'no error'), coalesce(det, '-');
    END IF;
    IF (SELECT wallet_id FROM transactions WHERE id = e1) <> w2 OR (SELECT balance FROM wallets WHERE id = w1) <> 1100 THEN
        RAISE EXCEPTION 'CHECK FAILED: the failed batch kept its first change';
    END IF;

    -- 3. A missing row fails the batch.
    err := NULL;
    BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM bulk_edit_transactions(jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'op', 'delete')));
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    RESET ROLE;
    IF err IS DISTINCT FROM 'transactions.bulk.errors.notFound' THEN
        RAISE EXCEPTION 'CHECK FAILED: a missing row gave %', coalesce(err, 'no error');
    END IF;

    -- 3b. An unknown type is refused.
    err := NULL;
    BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM bulk_edit_transactions(jsonb_build_array(jsonb_build_object('id', t1, 'op', 'update', 'set', jsonb_build_object('type', 'GIFT'))));
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    RESET ROLE;
    IF err IS DISTINCT FROM 'transactions.bulk.errors.invalidType' THEN
        RAISE EXCEPTION 'CHECK FAILED: an unknown type gave %', coalesce(err, 'no error');
    END IF;

    -- 4. Not signed in: refused.
    refused := false;
    BEGIN
        PERFORM set_config('role', 'anon', true);
        PERFORM bulk_edit_transactions('[]'::jsonb);
    EXCEPTION WHEN insufficient_privilege THEN
        refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'CHECK FAILED: anon could call the function'; END IF;

    RAISE EXCEPTION 'CHECK PASSED (rolled back, nothing kept)';
END
$check$;
