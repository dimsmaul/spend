# Spend services

Spend is split into services. Each one is its own Supabase project (database + Edge Functions).

| Service | Where | Supabase project | Status |
| --- | --- | --- | --- |
| **Transaction service** | `spend/supabase/` + `spend/supabase_schema.sql` | the existing project | live, unchanged |
| **Tenant service** | `services/tenant/` | a new project | new |
| **Finance service** | `services/finance/` | a new project | new |

## How they fit

- **One login.** People sign in with the transaction service's Supabase Auth, exactly as today. The
  tenant and finance services do not have users of their own: they check the same access token
  against the transaction project (`/auth/v1/user`).
- **Tenant service** owns companies (tenants), who belongs to which company, roles, and which
  permissions each role has. Each person gets their role per company, so one login automatically
  gets different access in different companies.
- **Finance service** owns company bookkeeping (chart of accounts, journals, invoices, bills,
  Indonesian tax). Every row carries a `tenant_id`. It never reads the tenant database: on every
  request it asks the tenant service "what may this user do in this tenant?" (`GET /tenants/:id/access`).
- The personal money data in the transaction service is not tenant-aware and is not touched.

```
browser ──(same access token)──► transaction service (auth + personal money)
   │                                   ▲ /auth/v1/user
   ├──────────────► tenant service ────┘
   └──────────────► finance service ──► tenant service (/tenants/:id/access)
```

## Switching it on

Web app (`spend/.env`):

| Variable | Effect when empty |
| --- | --- |
| `VITE_TENANT_SUPABASE_URL` | multi-tenant features are hidden |
| `VITE_FINANCE_SUPABASE_URL` | company finance is hidden (it also needs the tenant URL) |

Each service has its own secrets; see `tenant/README.md` and `finance/README.md`. A service whose
secrets are missing answers `503 {"error":"tenant_disabled"}` / `{"error":"finance_disabled"}`.

The API, schema and permission contract shared by all of this is in [CONTRACT.md](CONTRACT.md).

## Soon (concept only, not built)

### Audit
- Append-only `audit_events` per service: `tenant_id`, actor user id and email, action
  (`journal.post`, `role.update`, ...), target, before/after JSON, time, request id.
- Written in the same SQL function as the change it records, so a change without its audit row is
  impossible. No update or delete grants on the table.
- Read through a new `audit.read` permission; later a separate audit service could subscribe
  instead.

### Payroll (and PPh 21)
- Employees per tenant (NIK/NPWP, PTKP status, salary components, BPJS Kesehatan /
  Ketenagakerjaan).
- Monthly payroll run that posts one journal (salary expense, BPJS, PPh 21 payable, cash).
- PPh 21 with the TER monthly rates (PP 58/2023) and the December annual recalculation; bukti
  potong 1721-A1 and the Coretax export.
- New permissions `finance.payroll.read` / `finance.payroll.manage`. Kept out of the MVP because it
  needs employee master data and its own rules engine.
