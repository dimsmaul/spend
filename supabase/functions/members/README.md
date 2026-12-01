# Members Edge Function

Invite, list and remove. Members are Supabase Auth accounts. **All members are equal** (there are no
roles), and every member sees the same money data: the app does not separate data per user.

The function uses `SUPABASE_SERVICE_ROLE_KEY`, which Supabase provides to Edge Functions by itself.
No secret has to be added. It never touches the `profiles` table: deleting a profile row cascades to
wallets, transactions and other records that point at it.

## Who can manage members

**Every member**, meaning a signed-in account with a confirmed email that either existed before
`TRUSTED_BEFORE` (see `handler.ts`) or was created by an invitation. Accounts people register by
themselves are refused.

Nobody can remove their own account.

## Setup (Supabase Dashboard), needed to send invitations

1. **SMTP:** Authentication > Emails > SMTP Settings. Without your own SMTP server, Supabase only
   sends to members of the project's team, 2 emails per hour.
2. **Invite template:** Authentication > Emails > Templates > Invite user. The app asks for a code,
   not a link, so replace the body with:

   ```html
   <h2>You are invited</h2>
   <p>Open the app, tap "I have an invitation code", then enter your email and this code:</p>
   <h1>{{ .Token }}</h1>
   ```

3. Recommended: turn off public sign-ups (Authentication > Sign In / Providers > "Allow new users
   to sign up"). This function refuses self-registered accounts either way, but they can still
   sign in to the app. Invitations still work with sign-ups off.

## Deploy

From the `spend/` folder:

```sh
supabase functions deploy members
```

Leave JWT verification on (the default): do not deploy with `--no-verify-jwt`.

## Test

```sh
bun test supabase/functions
```

The tests use a fake network and need no keys.
