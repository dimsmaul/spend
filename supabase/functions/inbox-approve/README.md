# Inbox Approve Edge Function

Approves many Inbox drafts in one call ("Approve All" and "Approve selected" in the app). For the
whole batch it claims the drafts that are still pending, inserts their transactions, changes each
wallet balance once by the net amount, and adds expenses to the budgets covering their category and
budget month, all in a handful of requests. Approving a single draft still runs in the app.

It runs as the signed-in caller: their token is passed on to the database, never the service key.

If a step fails, the steps already done are undone and the drafts go back to pending. The requests
are not one database transaction, so a crash in the middle of undoing can leave a partial batch.

## Deploy

From the `spend/` folder:

```sh
supabase functions deploy inbox-approve --project-ref <your-project-ref>
```

Leave JWT verification on (the default). No secrets are needed.

## Test

```sh
bun test supabase/functions/inbox-approve
```

The tests use a fake database; they never call Supabase.
