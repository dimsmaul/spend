# AI settings Edge Function

The app (Profile > AI) picks the provider used by `advisor`, `receipt` and the chat bots:

| Provider | Model | Called through |
| --- | --- | --- |
| OpenRouter (default) | `OPENROUTER_MODEL`, default `deepseek/deepseek-v4.1-flash-1017` | HTTP, only providers that do not collect data |
| Anthropic | `claude-haiku-5-5` | the official `@anthropic-ai/sdk` |

The choice and the keys are stored in the closed `bot_config` table (row `ai`, see `../../bot.sql`).
A pasted key is checked with the provider first and is never sent back. Any member can change them.
Without a saved choice, OpenRouter with the `OPENROUTER_API_KEY` secret is used. If the choice cannot
be read, nothing is sent to either provider.

Who may spend on `advisor` and `receipt` is still the `ADVISOR_ALLOWED_EMAILS` secret.

## Deploy (from `spend/`)

```sh
supabase functions deploy ai
supabase functions deploy advisor
supabase functions deploy receipt
supabase functions deploy bot
supabase functions deploy bot-webhook --no-verify-jwt
```
