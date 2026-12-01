-- ==============================================================================
-- Deletes receipt photos older than 7 days, once a day. Run AFTER bot.sql and after the
-- bot-webhook function is deployed. Safe to run again. For another project, change the address.
--
-- The password comes from bot_config, so there is nothing to fill in.
-- Photos are removed through the function because deleting rows with SQL would leave the files.
-- ==============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Scheduling the same name again replaces the job. 18:00 UTC is 01:00 in Jakarta.
SELECT cron.schedule(
    'bot-receipt-cleanup',
    '0 18 * * *',
    $$
    SELECT net.http_post(
        url := 'https://vftrqhlbimufkbqnywyl.supabase.co/functions/v1/bot-webhook/cleanup',
        headers := jsonb_build_object(
            'x-admin-secret', (SELECT value->>'secret' FROM public.bot_config WHERE name = 'admin')
        ),
        timeout_milliseconds := 30000
    );
    $$
);
