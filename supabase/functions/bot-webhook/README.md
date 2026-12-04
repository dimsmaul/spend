# Chat bots

Send a receipt photo to Telegram, Discord or WhatsApp; it becomes a draft in the app's Inbox.
Nothing is recorded until it is approved. **Bots are set up from the app** (Profile > Bots): no
function secret has to be added for them.

| Function | Called by | JWT verification |
| --- | --- | --- |
| `bot` | the app (status, setup, connect, disconnect, view photo) | on |
| `bot-webhook` | the chat platforms, and the daily cleanup job | **off** |

`bot-webhook` has no login, so each route proves its caller: Telegram by a secret header, Discord and
WhatsApp by a signature over the body, the Discord sign-in by the one-time code, and `/cleanup` by a
password the database makes up.

Tokens and secrets are kept in `bot_config`, which only the server can read. They are never sent
back to the app. Any member can set up or replace a bot.

Both functions use the `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` secrets of the other functions.
The model must accept images. A linked account can add 50 receipts per 24 hours.

## Install on a project (once, from `spend/`)

1. Run `supabase/bot.sql`: closed tables and the private `receipts` bucket.
2. Deploy:
   ```sh
   supabase functions deploy bot
   supabase functions deploy bot-webhook --no-verify-jwt
   ```
3. Run `supabase/bot-cron.sql` (change the address for another project). It deletes photos daily.
   They are grouped by upload day, so one lives between 7 and about 9 days.

## What is entered in the app

| Platform | Entered | Done by the server | Possibly left by hand |
| --- | --- | --- | --- |
| Telegram | bot token from @BotFather | name, webhook secret, webhook | nothing |
| Discord | bot token, client secret | application id, public key, interactions address, user install, `/struk` | OAuth2 redirect address (Discord has no API for it) |
| WhatsApp | access token, phone number id, business account id, app secret | bot number, verify token, webhook address | callback address and verify token, if Meta refuses; also subscribe to the `messages` field if the app never did |

Use a permanent system user token for WhatsApp; the test token expires after a day.
`WHATSAPP_GRAPH_VERSION` is an optional secret, default `v26.0`.

## Category rules

When a photo is read, the account's `category_rules` rows are passed to the AI as hints (see
`supabase/category-rules.sql`). If the table is missing or cannot be read, receipts are read without them.

## Test

```sh
bun test supabase/functions
```

The tests use a fake network and need no keys. They have not talked to the real platforms.
