# Inbox Approve Edge Function

Approves many Inbox drafts in one call ("Approve All" and "Approve selected" in the app), all or
nothing. For a batch it claims the drafts that are still pending, inserts their transactions,
changes each wallet balance once by the net amount, and adds expenses to the budgets covering their
category and budget month. Approving a single draft still runs in the app.

The writes happen in the Postgres function `approve_inbox_items` (`supabase/inbox-approve.sql`),
in one database transaction: if anything fails, nothing is recorded and the drafts stay pending.
This edge function works out each draft's budget month from the cut-off setting
(`_shared/cutoff-math.ts`, shared with the app) and passes it to the database function.

It runs as the signed-in caller: their token is passed on to the database, never the service key.
The database function can only be called by signed-in users.

## Setup

1. Run `supabase/multi-currency.sql`, then `supabase/inbox-approve.sql`, in the Supabase SQL Editor
   (both safe to run again). The approve function reads the base amount the multi-currency trigger
   works out, so it needs that file first.
2. From the `spend/` folder:

```sh
supabase functions deploy inbox-approve --project-ref <your-project-ref>
```

Leave JWT verification on (the default). No secrets are needed.

## Test

```sh
bun test supabase/functions/inbox-approve
```

These tests use a fake network. To check the database function itself, paste
`supabase/inbox-approve-check.sql` into the SQL Editor: it approves made-up drafts, checks the
balances, budgets and the all-or-nothing behaviour, then rolls everything back. It always ends in
an error on purpose; "CHECK PASSED" means all good.
