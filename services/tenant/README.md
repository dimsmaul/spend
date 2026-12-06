# Tenant service

Companies (tenants), who belongs to them, their roles and the permissions of each role. It also
answers "what may this user do in this company?" (`GET /tenants/:id/access`), which the finance
service calls on every request. It has no users of its own: it checks the caller's access token
against the transaction project's Supabase Auth.

Endpoints, schema and permission catalogue: [../CONTRACT.md](../CONTRACT.md) ("Tenant service").

## Layout

```
supabase/config.toml                       project_id + verify_jwt = false
supabase/migrations/0001_tenant.sql        tables (RLS on, no policies), create_tenant, accept_invitation,
                                           create_role, update_role, last-Owner trigger
supabase/functions/tenant/index.ts         Deno entry
supabase/functions/tenant/handler.ts       routes, permission and Owner checks
supabase/functions/tenant/permissions.ts   permission catalogue, input checks
supabase/functions/_shared/http.ts         responses, CORS, identity check
test/migration.test.ts                     SQL tests in PGlite
```

## Secrets

| Secret | Value |
| --- | --- |
| `IDENTITY_SUPABASE_URL` | URL of the transaction project |
| `IDENTITY_SUPABASE_ANON_KEY` | its anon (publishable) key |

If either is missing the function answers `503 {"error":"tenant_disabled"}`. `SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` are built in.

## Deploy

Run from `services/tenant/`, with a new Supabase project for this service:

```sh
supabase link --project-ref <tenant-project-ref>
supabase db push
supabase functions deploy tenant --no-verify-jwt
supabase secrets set IDENTITY_SUPABASE_URL=https://<transaction-ref>.supabase.co \
  IDENTITY_SUPABASE_ANON_KEY=<transaction anon key>
```

The tables are only reachable with the service key (RLS on, no policies). Because the Data API
exposes the `public` schema, keep it that way: do not add policies.

Then set `VITE_TENANT_SUPABASE_URL=https://<tenant-ref>.supabase.co` in the web app.

## Test

```sh
bun test services/tenant
```
