-- Recurring transfers: a recurring rule of type 'TRANSFER' moves money from wallet_id to to_wallet_id.
-- Only needed for TRANSFER rules; expense/income rules keep working without it.
-- Run once in the Supabase SQL editor (idempotent). Not applied automatically.
ALTER TABLE public.recurring_rules
    ADD COLUMN IF NOT EXISTS to_wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL;
ALTER TABLE public.recurring_rules
    ADD COLUMN IF NOT EXISTS admin_fee NUMERIC(15, 2) NOT NULL DEFAULT 0;
