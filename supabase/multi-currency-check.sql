-- ==============================================================================
-- Checks multi-currency.sql (the transactions_fx trigger, the wallet currency lock and inbox
-- approve) against the real tables, then undoes everything. Run multi-currency.sql and
-- inbox-approve.sql first. Paste into the Supabase SQL Editor. It always ends in an error on
-- purpose, which rolls back every row it made:
--   "CHECK PASSED ..."  = all good, nothing kept
--   "CHECK FAILED: ..." = something is wrong, nothing kept
-- Made-up wallets, category, budget and rates only. XTS is the ISO code reserved for tests, so
-- no real rate or wallet can match.
-- ==============================================================================
DO $check$
DECLARE
    tag text := 'zz-check-' || substr(md5(random()::text), 1, 8);
    base text := base_currency();
    w_base uuid; w_xts uuid; w_spare uuid; cat uuid; bud uuid;
    t1 uuid; t2 uuid; t3 uuid; t4 uuid; d1 uuid;
    r record;
    err text;
BEGIN
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-base', 1000, base) RETURNING id INTO w_base;
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-xts', 100, 'XTS') RETURNING id INTO w_xts;
    INSERT INTO wallets (name, balance, currency) VALUES (tag || '-spare', 0, 'XTS') RETURNING id INTO w_spare;
    INSERT INTO categories (name) VALUES (tag) RETURNING id INTO cat;
    INSERT INTO budgets (category, period, target_amount) VALUES (tag, '2026-11', 1000000) RETURNING id INTO bud;
    INSERT INTO budget_categories (budget_id, category_id) VALUES (bud, cat);
    -- Friday and Monday rates; nothing on the weekend in between.
    INSERT INTO exchange_rates (base, currency, date, rate) VALUES
        (base, 'XTS', '2026-11-06', 16000),
        (base, 'XTS', '2026-11-09', 16100);

    -- 1. A Sunday row in the XTS wallet takes Friday's rate.
    INSERT INTO transactions (type, amount, category, description, wallet_id, date)
    VALUES ('EXPENSE', 10.5, tag, tag, w_xts, '2026-11-08') RETURNING id INTO t1;
    SELECT * INTO r FROM transactions WHERE id = t1;
    IF r.currency <> 'XTS' OR r.fx_rate <> 16000 OR r.base_amount <> 168000 THEN
        RAISE EXCEPTION 'CHECK FAILED: weekend row got % % %', r.currency, r.fx_rate, r.base_amount;
    END IF;

    -- 2. A base-currency row: rate 1, whatever rate is sent.
    INSERT INTO transactions (type, amount, category, description, wallet_id, date, fx_rate)
    VALUES ('EXPENSE', 2500, tag, tag, w_base, '2026-11-08', 99) RETURNING id INTO t2;
    SELECT * INTO r FROM transactions WHERE id = t2;
    IF r.currency <> base OR r.fx_rate <> 1 OR r.base_amount <> 2500 THEN
        RAISE EXCEPTION 'CHECK FAILED: base row got % % %', r.currency, r.fx_rate, r.base_amount;
    END IF;

    -- 3. A rate sent with the row is kept (the bank's own rate).
    INSERT INTO transactions (type, amount, category, description, wallet_id, date, fx_rate)
    VALUES ('EXPENSE', 2, tag, tag, w_xts, '2026-11-09', 15000) RETURNING id INTO t3;
    IF (SELECT base_amount FROM transactions WHERE id = t3) <> 30000 THEN
        RAISE EXCEPTION 'CHECK FAILED: a sent rate was not kept';
    END IF;

    -- 4. A new date takes that day's rate; a new amount keeps the rate.
    UPDATE transactions SET date = '2026-11-10' WHERE id = t1;
    SELECT * INTO r FROM transactions WHERE id = t1;
    IF r.fx_rate <> 16100 OR r.base_amount <> 169050 THEN
        RAISE EXCEPTION 'CHECK FAILED: after a date change % %', r.fx_rate, r.base_amount;
    END IF;
    UPDATE transactions SET amount = 20 WHERE id = t1;
    IF (SELECT base_amount FROM transactions WHERE id = t1) <> 322000 THEN
        RAISE EXCEPTION 'CHECK FAILED: an amount change did not update the base amount';
    END IF;

    -- 5. Moving a row to a wallet in another currency is refused; within a currency it is fine.
    err := NULL;
    BEGIN
        UPDATE transactions SET wallet_id = w_base WHERE id = t1;
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    IF err IS DISTINCT FROM 'transactions.errors.walletCurrencyChange' THEN
        RAISE EXCEPTION 'CHECK FAILED: a move across currencies gave %', coalesce(err, 'no error');
    END IF;
    UPDATE transactions SET wallet_id = w_spare WHERE id = t3;

    -- 6. No rate on or before the date: refused, never a guessed rate.
    err := NULL;
    BEGIN
        INSERT INTO transactions (type, amount, category, description, wallet_id, date)
        VALUES ('EXPENSE', 1, tag, tag, w_xts, '2026-01-01');
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    IF err IS DISTINCT FROM 'transactions.errors.noRate' THEN
        RAISE EXCEPTION 'CHECK FAILED: a row without a rate gave %', coalesce(err, 'no error');
    END IF;

    -- 7. Transfers: across currencies the received amount is required; within one it is dropped.
    err := NULL;
    BEGIN
        INSERT INTO transactions (type, amount, category, description, wallet_id, to_wallet_id, date)
        VALUES ('TRANSFER', 161000, tag, tag, w_base, w_xts, '2026-11-09');
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    IF err IS DISTINCT FROM 'transactions.errors.toAmountRequired' THEN
        RAISE EXCEPTION 'CHECK FAILED: a transfer without a received amount gave %', coalesce(err, 'no error');
    END IF;
    INSERT INTO transactions (type, amount, category, description, wallet_id, to_wallet_id, to_amount, date)
    VALUES ('TRANSFER', 161000, tag, tag, w_base, w_xts, 10, '2026-11-09') RETURNING id INTO t4;
    IF (SELECT to_amount FROM transactions WHERE id = t4) <> 10 THEN
        RAISE EXCEPTION 'CHECK FAILED: the received amount was not kept';
    END IF;
    INSERT INTO transactions (type, amount, category, description, wallet_id, to_wallet_id, to_amount, date)
    VALUES ('TRANSFER', 5, tag, tag, w_xts, w_spare, 7, '2026-11-09') RETURNING id INTO t4;
    IF (SELECT to_amount FROM transactions WHERE id = t4) IS NOT NULL THEN
        RAISE EXCEPTION 'CHECK FAILED: a same-currency transfer kept a received amount';
    END IF;

    -- 8. No wallet: the base currency.
    INSERT INTO transactions (type, amount, category, description, date)
    VALUES ('INCOME', 300, tag, tag, '2026-11-09') RETURNING id INTO t4;
    SELECT * INTO r FROM transactions WHERE id = t4;
    IF r.currency <> base OR r.base_amount <> 300 THEN
        RAISE EXCEPTION 'CHECK FAILED: a row without a wallet got % %', r.currency, r.base_amount;
    END IF;

    -- 9. A wallet's currency is locked once it has rows; an unused wallet may still change.
    err := NULL;
    BEGIN
        UPDATE wallets SET currency = base WHERE id = w_xts;
    EXCEPTION WHEN raise_exception THEN
        err := SQLERRM;
    END;
    IF err IS DISTINCT FROM 'wallets.errors.currencyLocked' THEN
        RAISE EXCEPTION 'CHECK FAILED: changing a used wallet''s currency gave %', coalesce(err, 'no error');
    END IF;
    INSERT INTO wallets (name, currency) VALUES (tag || '-unused', 'XTS') RETURNING id INTO w_spare;
    UPDATE wallets SET currency = base WHERE id = w_spare;

    -- 10. Inbox approve: the wallet moves by the amount, the budget by the base amount.
    INSERT INTO transaction_inbox (description, amount, date, category, wallet_id, status, raw_data) VALUES
        (tag, 3, '2026-11-09', tag, w_xts, 'PENDING', '{"type":"EXPENSE"}') RETURNING id INTO d1;
    UPDATE budgets SET spent_amount = 0 WHERE id = bud;
    PERFORM approve_inbox_items(ARRAY[d1], NULL, '{}');
    IF (SELECT balance FROM wallets WHERE id = w_xts) <> 97 THEN
        RAISE EXCEPTION 'CHECK FAILED: wallet is %, expected 97', (SELECT balance FROM wallets WHERE id = w_xts);
    END IF;
    IF (SELECT spent_amount FROM budgets WHERE id = bud) <> 48300 THEN
        RAISE EXCEPTION 'CHECK FAILED: budget spent %, expected 48300', (SELECT spent_amount FROM budgets WHERE id = bud);
    END IF;

    -- 11. Deleting a wallet row keeps its transactions' currency and base amount.
    DELETE FROM wallets WHERE id = w_xts;
    SELECT * INTO r FROM transactions WHERE id = t1;
    IF r.wallet_id IS NOT NULL OR r.currency <> 'XTS' OR r.base_amount <> 322000 THEN
        RAISE EXCEPTION 'CHECK FAILED: after the wallet was deleted % % %', r.wallet_id, r.currency, r.base_amount;
    END IF;

    RAISE EXCEPTION 'CHECK PASSED (rolled back, nothing kept)';
END
$check$;
