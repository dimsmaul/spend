# Advisor Edge Function

Keeps the AI key on the server. The app sends the question and the records the user mentioned
(`@transaksi`, `@budget`, ...); this function checks who is asking and forwards it to OpenRouter.

## Secrets

| Name | Required | Meaning |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | yes | OpenRouter key. Give it a **credit limit** in OpenRouter: that is the hard spending cap. |
| `ADVISOR_ALLOWED_EMAILS` | yes | Comma-separated emails allowed to use the advisor. Empty means nobody. |
| `OPENROUTER_MODEL` | no | Defaults to `deepseek/deepseek-v4.1-flash-1017`. Changing it needs no code change. |

Requests are routed only to providers that do not collect user data
(`provider.data_collection: "deny"`). If no provider of the chosen model qualifies, requests fail.

## Attached files

The app reads attached files on the device. Documents arrive as text, last in `context`, under
`## Attached file: <name>`. Photos arrive in `images` (only with `actions: true`): at most 3 jpeg, png or
webp data URLs of up to 1,500,000 characters each. Errors: `too_many_images`, `image_too_large`,
`bad_image`, and `images_unsupported` when the OpenRouter model (`OPENROUTER_MODEL`) cannot read
pictures. Both default models can.

## Setup

Set the secrets in the Supabase Dashboard (Edge Functions > Secrets). That keeps the key out of the
shell history. Then, from the `spend/` folder:

```sh
supabase login
supabase link --project-ref <your-project-ref>
supabase functions deploy advisor
```

Leave JWT verification on (the default): do not deploy with `--no-verify-jwt`.

## Test

```sh
bun test supabase/functions/advisor
```

The tests use a fake network; they never call OpenRouter and need no key.

## Category rules (optional)

With `actions: true` the app may also send `categoryRules: [{ "category": "...", "pattern": "..." }]`
(priority order, from the `category_rules` table, see `supabase/category-rules.sql`). They are
appended to the instructions so imported or added transactions get the user's categories.

## More actions (`version: 2`)

With `actions: true` and `version: 2` the instructions also describe transfers (`"kind":"transfer"`),
converting a row to a transfer and back (`"op":"convert"`), recurring schedules (`"kind":"recurring"`,
`"op":"recur"`, `"op":"pause"`, `"op":"resume"`), category rules (`"kind":"rule"`, edit by `k…` ref) and
bulk edits (a `<bulk>` block with a filter and what to set, including turning rows into transfers) and
Inbox drafts (edit by `i…` ref, `"op":"approve"`, `"op":"discard"`, `{"op":"rules","kind":"inbox"}`). The app shows each of these on a card and
runs it only after Confirm, except a draft edit, which runs at once like other edits. Apps that do not send `version: 2` get the earlier instructions unchanged.

## What this does not cover

There is no per-user request limit in the function. Spending is capped by the credit limit on the
OpenRouter key. The database tables are still readable with the public key (see
`supabase_schema.sql`); this function does not change that.
