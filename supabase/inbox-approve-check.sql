-- ==============================================================================
-- Checks approve_inbox_items (inbox-approve.sql) against the real tables, then undoes everything.
-- Paste into the Supabase SQL Editor. It always ends in an error on purpose, which rolls back
-- every row it made:
--   "CHECK PASSED ..."  = all good, nothing kept
--   "CHECK FAILED: ..." = something is wrong, nothing kept
-- Made-up wallets, category, budgets and drafts only; random names so nothing real matches.
-- ==============================================================================
DO $check$
DECLARE
    tag text := 'zz-check-' || substr(md5(random()::text), 1, 8);
    w1 uuid; w2 uuid; cat uuid; nov uuid; dec uuid;
    d1 uuid; d2 uuid; d3 uuid; d4 uuid; d5 uuid; d6 uuid; d7 uuid; d8 uuid;
    tx_before bigint := (SELECT count(*) FROM transactions);
    n integer;
    refused boolean;
BEGIN
    INSERT INTO wallets (name, balance) VALUES (tag || '-w1', 1000) RETURNING id INTO w1;
    INSERT INTO wallets (name, balance) VALUES (tag || '-w2', 0) RETURNING id INTO w2;
    INSERT INTO categories (name) VALUES (tag) RETURNING id INTO cat;
    INSERT INTO budgets (category, period, target_amount) VALUES (tag, '2026-11', 1000) RETURNING id INTO nov;
    INSERT INTO budgets (category, period, target_amount) VALUES (tag, '2026-12', 1000) RETURNING id INTO dec;
    INSERT INTO budget_categories (budget_id, category_id) VALUES (nov, cat), (dec, cat);

    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 500, '2026-11-10', 'Pendapatan', w1, 'PENDING', '{"type":"INCOME"}') RETURNING id INTO d1;
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 200, '2026-11-10', tag, w1, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d2;
    -- Dated November, but the cut-off puts it in December's budget (passed in p_periods).
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 50, '2026-11-28', tag, w1, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d3;
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 70, '2026-11-11', tag, w2, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d4;
    -- Already approved: must be left alone.
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 999, '2026-11-12', tag, w1, 'APPROVED', '{"type":"EXPENSE"}') RETURNING id INTO d5;
    -- No wallet: goes to the fallback wallet.
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 30, '2026-11-13', tag, NULL, 'PENDING', NULL) RETURNING id INTO d6;

    -- 1. The batch, as a signed-in user.
    PERFORM set_config('role', 'authenticated', true);
    n := approve_inbox_items(ARRAY[d1, d2, d3, d4, d5, d6], w2, jsonb_build_object(d3::text, '2026-12'));
    RESET ROLE;
    IF n <> 5 THEN RAISE EXCEPTION 'CHECK FAILED: approved % drafts, expected 5', n; END IF;
    IF (SELECT count(*) FROM transactions) - tx_before <> 5 THEN
        RAISE EXCEPTION 'CHECK FAILED: % transactions added, expected 5', (SELECT count(*) FROM transactions) - tx_before;
    END IF;
    IF (SELECT balance FROM wallets WHERE id = w1) <> 1250 THEN
        RAISE EXCEPTION 'CHECK FAILED: wallet 1 is %, expected 1250', (SELECT balance FROM wallets WHERE id = w1);
    END IF;
    IF (SELECT balance FROM wallets WHERE id = w2) <> -100 THEN
        RAISE EXCEPTION 'CHECK FAILED: wallet 2 is %, expected -100', (SELECT balance FROM wallets WHERE id = w2);
    END IF;
    IF (SELECT spent_amount FROM budgets WHERE id = nov) <> 300 OR (SELECT spent_amount FROM budgets WHERE id = dec) <> 50 THEN
        RAISE EXCEPTION 'CHECK FAILED: budgets spent % / %, expected 300 / 50',
            (SELECT spent_amount FROM budgets WHERE id = nov), (SELECT spent_amount FROM budgets WHERE id = dec);
    END IF;
    IF EXISTS (SELECT 1 FROM transactions WHERE description = tag AND amount = 999) THEN
        RAISE EXCEPTION 'CHECK FAILED: the already approved draft was posted';
    END IF;
    IF (SELECT wallet_id FROM transactions WHERE description = tag AND amount = 30) <> w2 THEN
        RAISE EXCEPTION 'CHECK FAILED: the draft without a wallet did not use the fallback wallet';
    END IF;
    IF (SELECT type FROM transactions WHERE description = tag AND amount = 500) <> 'INCOME' THEN
        RAISE EXCEPTION 'CHECK FAILED: the income draft was not posted as income';
    END IF;

    -- 2. The same ids again: nothing to do.
    PERFORM set_config('role', 'authenticated', true);
    n := approve_inbox_items(ARRAY[d1, d2, d3, d4, d6], w2, '{}');
    RESET ROLE;
    IF n <> 0 THEN RAISE EXCEPTION 'CHECK FAILED: second call approved %, expected 0', n; END IF;

    -- 3. All or nothing: d8 has no wallet and the fallback does not exist, so the insert fails.
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 100, '2026-11-14', tag, w1, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d7;
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 40, '2026-11-14', tag, NULL, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d8;
    BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM approve_inbox_items(ARRAY[d7, d8], gen_random_uuid(), '{}');
        RAISE EXCEPTION 'CHECK FAILED: a batch with a missing wallet was accepted';
    EXCEPTION WHEN foreign_key_violation THEN
        NULL;
    END;
    RESET ROLE;
    IF (SELECT count(*) FROM transaction_inbox WHERE id IN (d7, d8) AND status = 'PENDING') <> 2 THEN
        RAISE EXCEPTION 'CHECK FAILED: drafts of the failed batch are not pending';
    END IF;
    IF (SELECT balance FROM wallets WHERE id = w1) <> 1250 OR (SELECT spent_amount FROM budgets WHERE id = nov) <> 300 THEN
        RAISE EXCEPTION 'CHECK FAILED: the failed batch changed a balance or budget';
    END IF;
    IF (SELECT count(*) FROM transactions) - tx_before <> 5 THEN
        RAISE EXCEPTION 'CHECK FAILED: the failed batch left transactions';
    END IF;

    -- 4. Not signed in: refused.
    refused := false;
    BEGIN
        PERFORM set_config('role', 'anon', true);
        PERFORM approve_inbox_items(ARRAY[d7], NULL, '{}');
    EXCEPTION WHEN insufficient_privilege THEN
        refused := true;
    END;
    RESET ROLE;
    IF NOT refused THEN RAISE EXCEPTION 'CHECK FAILED: anon could call the function'; END IF;

    RAISE EXCEPTION 'CHECK PASSED (rolled back, nothing kept)';
END
$check$;
