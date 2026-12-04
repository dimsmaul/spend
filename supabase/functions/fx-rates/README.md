# FX Rates Edge Function

Saves daily exchange rates in `exchange_rates`: Bank Indonesia's rates for the 26 currencies it
publishes, read through [Frankfurter](https://frankfurter.dev) (free, no key). Each row is the
number of base-currency units (IDR unless changed in Settings) for one unit of the currency.

A currency with nothing saved yet gets its whole history from 2 January 2024, where Frankfurter's
Bank Indonesia data begins; after that each run starts from the last saved day. Rows written in a
wallet of another currency are converted by the `transactions_fx` trigger with the latest rate on
or before their date (`supabase/multi-currency.sql`). A wallet can only be given a currency that
already has rates, so run this once before using foreign wallets.

It is called by the database's scheduled job and proves itself with the bot's admin password
(`bot_config` row `admin`, made by `supabase/bot.sql`), like the receipt cleanup.

## Setup

1. Run `supabase/multi-currency.sql`, then `supabase/inbox-approve.sql` again, in the SQL Editor.
2. From the `spend/` folder:

```sh
supabase functions deploy fx-rates --no-verify-jwt --project-ref <your-project-ref>
```

3. Put your project address in `supabase/fx-rates-cron.sql` and run it in the SQL Editor.
4. Load the history once, without waiting for the schedule:

```sql
SELECT net.http_post(
    url := 'https://<your-project-ref>.supabase.co/functions/v1/fx-rates',
    headers := jsonb_build_object('x-admin-secret', (SELECT value->>'secret' FROM public.bot_config WHERE name = 'admin')),
    timeout_milliseconds := 120000
);
```

## Test

```sh
bun test supabase/functions/fx-rates
```

The tests use a fake network. To check the trigger, paste `supabase/multi-currency-check.sql`
into the SQL Editor: it ends in an error on purpose; "CHECK PASSED" means all good.
