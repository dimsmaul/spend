# Score Edge Function

Rates one budget month from 0 to 100 with the AI provider chosen for the project, and keeps the
result in `financial_scores`. The web app calculates the figures and asks for the rating the first
time the report page is opened on or after the last day of a budget month (the day before the next
cut-off). A month is rated once.

Same access rule and secrets as the `advisor` function (`ADVISOR_ALLOWED_EMAILS`).

## Setup

1. Run `supabase/score.sql` once in the Supabase SQL Editor.
2. From the `spend/` folder:

```sh
supabase functions deploy score --project-ref <your-project-ref>
```

Leave JWT verification on (the default): do not deploy with `--no-verify-jwt`.

## Re-rating a month

Delete its row in the SQL Editor; it is rated again the next time the report page is opened, if it
is still the latest released month.

```sql
DELETE FROM public.financial_scores WHERE period = '2026-11';
```

## Test

```sh
bun test supabase/functions/score
```

The tests use a fake network; they never call an AI provider.
