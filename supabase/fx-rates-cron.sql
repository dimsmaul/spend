-- ==============================================================================
-- Fetches exchange rates once a day. Run AFTER multi-currency.sql and bot.sql (the password
-- comes from bot_config 'admin'), and after the fx-rates function is deployed. Safe to run again.
-- CHANGE THE ADDRESS to your own project's (Project Settings > API > Project URL).
--
-- The first call loads each currency's history from 2 Jan 2024, so call it once by hand after
-- deploying (or wait for the schedule) before giving any wallet another currency.
-- ==============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Scheduling the same name again replaces the job. 11:00 UTC is 18:00 in Jakarta, after Bank
-- Indonesia's rates of the day are out. Monday to Friday: there are none on weekends.
SELECT cron.schedule(
    'fx-rates',
    '0 11 * * 1-5',
    $$
    SELECT net.http_post(
        url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/fx-rates',
        headers := jsonb_build_object(
            'x-admin-secret', (SELECT value->>'secret' FROM public.bot_config WHERE name = 'admin')
        ),
        timeout_milliseconds := 120000
    );
    $$
);
