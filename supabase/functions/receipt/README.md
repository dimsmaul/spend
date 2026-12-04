# Receipt Edge Function

Smart receipt scan for the mobile app. The phone reads the text of the photo itself and sends only
that text, with long digit runs (card and account numbers) removed. This function asks the model to
turn it into store, date, total, items and category. A date or total that cannot be read comes back
as `null`.

It uses the same login gate and the same secrets as the advisor (`../_shared/gate.ts`), so there is
nothing new to set. See `../advisor/README.md`.

## Deploy

From the `spend/` folder:

```sh
supabase functions deploy receipt
```

Leave JWT verification on (the default): do not deploy with `--no-verify-jwt`.

## Category rules (optional)

The app may send `rules: [{ "category": "Transport", "pattern": "GOJEK|GRAB" }, ...]` next to
`categories`, in priority order. They are added to the prompt as hints; rules for a category not in
`categories` are dropped. Without them nothing changes.

## Test

```sh
bun test supabase/functions
```

The tests use a fake network; they never call OpenRouter and need no key.
