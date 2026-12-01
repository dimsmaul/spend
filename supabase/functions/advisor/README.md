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

## What this does not cover

There is no per-user request limit in the function. Spending is capped by the credit limit on the
OpenRouter key. The database tables are still readable with the public key (see
`supabase_schema.sql`); this function does not change that.
