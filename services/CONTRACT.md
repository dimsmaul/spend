# Service contract

Source of truth for the tenant service, the finance service and the web app. Change this file
first when a contract changes.

## Common rules

- **Runtime:** Supabase Edge Functions (Deno). One function per service: `tenant` and `finance`.
  Routing is done inside the function on the path after `/functions/v1/<name>`.
- **Layout per service** (mirrors `spend/supabase/functions/*`):
  ```
  services/<svc>/supabase/config.toml           # project_id + [functions.<svc>] verify_jwt = false
  services/<svc>/supabase/migrations/NNNN_*.sql
  services/<svc>/supabase/functions/<svc>/index.ts    # Deno entry only: Deno.serve(createHandler({ env, fetch }))
  services/<svc>/supabase/functions/<svc>/handler.ts  # all logic, no Deno APIs, testable with bun
  services/<svc>/supabase/functions/<svc>/*.test.ts   # bun:test, fake fetch
  services/<svc>/supabase/functions/_shared/*.ts
  services/<svc>/test/*.test.ts                       # SQL tests: run migrations in @electric-sql/pglite
  services/<svc>/README.md                            # secrets, deploy, endpoints
  ```
  Edge Function imports are relative with `.ts` extensions. No imports across services or into
  `spend/src`. `verify_jwt = false` because the token comes from another project; the function
  verifies it itself.
- **Database access** from a function: PostgREST and RPC over `fetch`, using the project's
  built-in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Every table has RLS enabled and **no
  policies** (only the service key can reach it). Anything that must be atomic (more than one
  write, numbering, balance checks) is a SQL function called via `/rest/v1/rpc/<fn>`.
- **Who is calling:** `Authorization: Bearer <token from the transaction project>`. The tenant
  service checks it with `GET {IDENTITY_SUPABASE_URL}/auth/v1/user` (headers `authorization`,
  `apikey: IDENTITY_SUPABASE_ANON_KEY`). Accept only users with a confirmed email; lowercase the email.
- **Responses:** JSON. Success: the object, or `{ "items": [...], "total": n }` for lists
  (`?page=1&page_size=50`, max 200). Errors: `{ "error": "<snake_case_code>" }` with status
  400 invalid input, 401 `not_signed_in`, 403 `forbidden`, 404 `not_found`, 409 conflict codes,
  503 `tenant_disabled` / `finance_disabled`. The web app translates codes.
- **CORS:** allow origin `*`, headers `authorization, apikey, content-type, x-client-info`,
  methods `GET, POST, PATCH, DELETE, OPTIONS`.
- **IDs** are uuid. Dates are `YYYY-MM-DD`. Money is `numeric(18,2)`, IDR only, sent as JSON numbers.

## Permissions

Static catalogue (the tenant service returns it from `GET /permissions`):

| Key | Allows |
| --- | --- |
| `tenant.settings.manage` | edit company profile |
| `tenant.members.read` | see members |
| `tenant.members.manage` | invite, change role, remove members; manage invitations |
| `tenant.roles.manage` | create, edit, delete roles and their permissions |
| `finance.accounts.read` | see chart of accounts and finance settings |
| `finance.accounts.manage` | edit chart of accounts, account mapping, run setup |
| `finance.periods.manage` | create/close/reopen fiscal years |
| `finance.journals.read` | see journals and fiscal years |
| `finance.journals.manage` | create, edit, post, void, delete manual journals |
| `finance.contacts.read` / `finance.contacts.manage` | customers and vendors |
| `finance.invoices.read` / `finance.invoices.manage` | sales invoices |
| `finance.bills.read` / `finance.bills.manage` | purchase bills |
| `finance.payments.manage` | record payments on invoices and bills |
| `finance.tax.read` | tax recaps and Coretax exports |
| `finance.reports.read` | trial balance, general ledger, balance sheet, profit and loss |

Roles created with every tenant:

| Role | System (locked) | Permissions |
| --- | --- | --- |
| Owner | yes | all, cannot be edited or deleted |
| Admin | no | all |
| Accountant | no | every `finance.*` + `tenant.members.read` |
| Viewer | no | every `*.read` |

Rules: a tenant always keeps at least one Owner (enforced in SQL, serialised per tenant). Only an
Owner can make someone an Owner or change/remove an Owner. A role with members cannot be deleted.
Unknown permission keys are rejected. **No escalation:** a non-Owner can never assign, invite with,
create or edit a role holding a permission they do not hold themselves, and cannot change or remove
a member whose role holds such a permission (403 `forbidden`).

## Tenant service

Secrets: `IDENTITY_SUPABASE_URL`, `IDENTITY_SUPABASE_ANON_KEY` (the transaction project). Missing →
`503 tenant_disabled`. Built-in: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

### Schema (`services/tenant/supabase/migrations/0001_tenant.sql`)

```
tenants(id, name not null, legal_name, npwp, address, is_pkp bool default false,
        created_by uuid not null, created_at, updated_at)
roles(id, tenant_id → tenants on delete cascade, name not null, is_system bool default false,
      created_at; unique (tenant_id, lower(name)))
role_permissions(role_id → roles on delete cascade, permission text, primary key (role_id, permission))
memberships(tenant_id → tenants cascade, user_id uuid, email text not null, role_id → roles restrict,
            created_at; primary key (tenant_id, user_id))
invitations(id, tenant_id → tenants cascade, email text not null (lowercase), role_id → roles cascade,
            invited_by uuid, status PENDING|ACCEPTED|DECLINED|REVOKED, created_at;
            one PENDING per (tenant_id, email))
```
SQL functions: `create_tenant(p_name, p_legal_name, p_npwp, p_address, p_is_pkp, p_user_id, p_email)
→ uuid` (tenant + 4 roles + their permissions + Owner membership, atomically);
`accept_invitation(p_invitation_id, p_user_id, p_email) → uuid tenant_id` (email must match, status
PENDING); last-Owner guard as a trigger on `memberships`.

### Endpoints (base `/functions/v1/tenant`)

| Method & path | Permission | Body → Response |
| --- | --- | --- |
| `GET /permissions` | signed in | `{ items: [{ key, group: "tenant"\|"finance" }] }` |
| `GET /me` | signed in | `{ user: {id,email}, tenants: [{ id, name, role: {id,name,is_system}, permissions: string[] }], invitations: [{ id, tenant_id, tenant_name, role_name, created_at }] }` |
| `POST /tenants` | signed in | `{ name, legal_name?, npwp?, address?, is_pkp? }` → tenant |
| `GET /tenants/:id` | member | tenant |
| `PATCH /tenants/:id` | `tenant.settings.manage` | same fields as create → tenant |
| `GET /tenants/:id/access` | member | `{ tenant_id, user_id, email, role: {id,name,is_system}, permissions }` (403 if not a member) |
| `GET /tenants/:id/members` | `tenant.members.read` | `{ items: [{ user_id, email, role: {id,name,is_system}, created_at }], total }` |
| `PATCH /tenants/:id/members/:userId` | `tenant.members.manage` | `{ role_id }` → member |
| `DELETE /tenants/:id/members/:userId` | `tenant.members.manage` (or yourself, to leave) | `{ ok: true }` |
| `GET /tenants/:id/invitations` | `tenant.members.manage` | pending invitations |
| `POST /tenants/:id/invitations` | `tenant.members.manage` | `{ email, role_id }` → invitation (409 `already_member`, 409 `already_invited`) |
| `DELETE /tenants/:id/invitations/:invId` | `tenant.members.manage` | revoke → `{ ok: true }` |
| `POST /invitations/:id/accept` | invitee (email match) | → `{ tenant_id }` |
| `POST /invitations/:id/decline` | invitee | → `{ ok: true }` |
| `GET /tenants/:id/roles` | `tenant.members.read` or `tenant.roles.manage` | `{ items: [{ id, name, is_system, permissions, member_count }] }` |
| `POST /tenants/:id/roles` | `tenant.roles.manage` | `{ name, permissions }` → role |
| `PATCH /tenants/:id/roles/:roleId` | `tenant.roles.manage` | `{ name?, permissions? }` → role (403 `role_locked` for system) |
| `DELETE /tenants/:id/roles/:roleId` | `tenant.roles.manage` | 409 `role_in_use`, 403 `role_locked` |

Invitations: the invitee sees them in `GET /me` after signing in with that email (sign-up itself
stays in the transaction service). No email is sent by this service.

## Finance service

Secrets: `TENANT_SERVICE_URL` (e.g. `https://<tenant-ref>.supabase.co/functions/v1/tenant`).
Missing → `503 finance_disabled`. Built-in: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

Every route is under `/tenants/:tenantId/`. For each request the function calls
`GET {TENANT_SERVICE_URL}/tenants/:tenantId/access` forwarding the caller's `Authorization` header;
401/403 from there are passed through; then the route's permission is checked.

Function code is split into route modules so parts can grow independently:
`handler.ts` (router, access check), `ledger.ts`, `documents.ts`, `tax.ts`, and `money.ts`
(pure maths, below). Each module exports `routes: Route[]`.

### Money maths (`money.ts`, pure, unit tested)

```
PPN_RATE = 0.12
ppn_mode: NONE | DPP_NILAI_LAIN | FULL
lineAmount   = qty * unit_price, rounded half-up to the sen in integer maths
               (qty × 10⁴ and unit_price × 10² as BigInt; product + 5000 then ÷ 10000)
subtotal     = Σ lineAmount
dpp          = NONE → subtotal; DPP_NILAI_LAIN → floor(subtotal * 11 / 12); FULL → subtotal
ppn          = NONE → 0; otherwise floor(dpp * PPN_RATE)
total        = subtotal + ppn
wht_amount   = wht_type NONE → 0; otherwise floor(subtotal * wht_rate)
```
`floor` rounds down to a whole rupiah. DPP nilai lain 11/12 at 12% is the PMK 131/2024 rule for
non-luxury goods/services; FULL is for luxury goods.

Withholding presets (`GET /tax/presets` → `{key, wht_type, label, rate, tax_object_code}`; the
document stores the chosen `wht_preset` key so the Bupot export can fill Kode Objek Pajak; the user
can still type any rate):
PPh 23 jasa 2%; PPh 23 dividen/bunga/royalti/hadiah 15%; PPh 4(2) sewa tanah/bangunan 10%;
PPh 4(2) jasa konstruksi pelaksana kualifikasi kecil 1.75%, menengah/besar 2.65%, tanpa kualifikasi 4%;
PPh 4(2) konsultansi konstruksi berkualifikasi 3.5%, tanpa kualifikasi 6%.

### Schema

`0001_ledger.sql`:
```
finance_settings(tenant_id pk, ar_account_id, ap_account_id, ppn_output_account_id,
                 ppn_input_account_id, pph23_prepaid_account_id, pph23_payable_account_id,
                 pph42_prepaid_account_id, pph42_payable_account_id,
                 retained_earnings_account_id, created_at, updated_at)   -- all → accounts
accounts(id, tenant_id, code, name, type ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE,
         parent_id → accounts null, is_active default true, created_at; unique (tenant_id, code))
fiscal_years(id, tenant_id, name, start_date, end_date, status OPEN|CLOSED, created_at;
             start_date < end_date; no overlap per tenant (trigger))
journal_entries(id, tenant_id, number null (set when posted, unique per tenant), date, memo,
                status DRAFT|POSTED|VOID,
                source_type MANUAL|INVOICE|INVOICE_PAYMENT|BILL|BILL_PAYMENT|REVERSAL,
                source_id uuid null, reversal_of → journal_entries null,
                created_by uuid, posted_at, created_at, updated_at)
journal_lines(id, entry_id → journal_entries cascade, tenant_id, line_no, account_id → accounts,
              debit numeric(18,2) default 0, credit numeric(18,2) default 0, memo;
              debit >= 0, credit >= 0, exactly one of them > 0)
document_counters(tenant_id, prefix, year, last int, primary key (tenant_id, prefix, year))
```
SQL functions:
- `next_number(p_tenant, p_prefix, p_year) → text` like `JV-2026-0001` (row lock on the counter).
- `post_journal(p_entry_id, p_user) → void`: DRAFT only; ≥ 2 lines; Σdebit = Σcredit > 0; every
  account active and of the same tenant; date inside an OPEN fiscal year; assigns `JV-` number.
- `create_posted_journal(p_tenant, p_date, p_memo, p_source_type, p_source_id, p_lines jsonb, p_user)
  → uuid`: inserts and posts in one go (`p_lines`: `[{account_id, debit, credit, memo}]`). Used by the
  documents SQL functions.
- `reverse_journal(p_entry_id, p_date, p_user) → uuid`: POSTED only; posts a REVERSAL entry with
  debit/credit swapped, marks the original VOID.
- Triggers: lines of a POSTED/VOID entry cannot change; a POSTED entry may only change to VOID.
- `seed_chart_of_accounts(p_tenant) → void`: idempotent Indonesian starter COA (codes like
  `1-1100 Kas`, `1-1200 Bank`, `1-1300 Piutang Usaha`, `1-1400 PPN Masukan`,
  `1-1500 PPh 23 Dibayar Dimuka`, `1-1510 PPh 4(2) Dibayar Dimuka`, `2-1100 Utang Usaha`,
  `2-1200 PPN Keluaran`, `2-1300 Utang PPh 23`, `2-1310 Utang PPh 4(2)`, `3-1000 Modal`,
  `3-2000 Laba Ditahan`, `4-1000 Pendapatan Usaha`, `5-1000 Harga Pokok Penjualan`,
  `6-1000 Beban Operasional`, ...) and fills `finance_settings` mapping.

`0002_documents.sql`:
```
contacts(id, tenant_id, kind CUSTOMER|VENDOR|BOTH, name, npwp, nik, address, email,
         is_active default true, created_at, updated_at)
invoices(id, tenant_id, number null (INV-YYYY-NNNN when posted), contact_id → contacts, date, due_date,
         ppn_mode, subtotal, dpp, ppn, total, wht_type NONE|PPH23|PPH4_2, wht_rate numeric(7,4),
         wht_amount, paid_amount default 0, wht_settled default 0,
         status DRAFT|POSTED|PARTIAL|PAID|VOID, journal_entry_id, memo, created_by, created_at, updated_at)
invoice_lines(id, invoice_id → invoices cascade, tenant_id, line_no, description, qty numeric(18,4),
              unit_price numeric(18,2), amount numeric(18,2), account_id → accounts)
bills(...same as invoices, number BILL-YYYY-NNNN, plus vendor_ref text)
bill_lines(...same as invoice_lines, bill_id)
payments(id, tenant_id, document_type INVOICE|BILL, document_id, date, amount (cash),
         wht_amount default 0, wht_base default 0, cash_account_id → accounts, journal_entry_id,
         status ACTIVE|VOID default ACTIVE, voided_at, reversal_entry_id, created_by, created_at)
-- invoices and bills also carry wht_preset text null (a preset key)
```
- `save_document(p_kind INVOICE|BILL, p_tenant, p_id null=create, p_header jsonb, p_lines jsonb, p_user)
  → uuid`: creates or replaces a DRAFT and its lines in one transaction. Triggers refuse any change
  to lines, money, contact or dates of a document that is not DRAFT.
SQL functions (all atomic, all verify the tenant of every referenced row):
- `post_invoice(p_id, p_user)`: DRAFT → POSTED, number, journal
  Dr AR `total` / Cr each line's revenue account `amount` / Cr PPN Keluaran `ppn`.
- `pay_invoice(p_id, p_date, p_amount, p_wht_amount, p_cash_account_id, p_user) → payment id`:
  `p_amount + p_wht_amount ≤ total − paid_amount − wht_settled` and
  `wht_settled + p_wht_amount ≤ wht_amount` (`wht_exceeds_document`); the cash account must be an
  active asset that is not one of the mapped control accounts (`invalid_cash_account`);
  `wht_base = subtotal × p_wht_amount / wht_amount`; journal Dr cash `amount` /
  Dr PPh 23 or 4(2) Dibayar Dimuka `wht` / Cr AR `amount + wht`; status PARTIAL or PAID.
- `void_payment(p_payment_id, p_date, p_user, p_tenant)`: ACTIVE only (`payment_voided`); reverses
  its journal, takes it off `paid_amount`/`wht_settled`, recomputes the status, marks it VOID.
- `void_invoice(p_id, p_date, p_user)`: POSTED with no ACTIVE payments only; reverses its journal; VOID.
- `post_bill`, `pay_bill`, `void_bill`: mirror image — Dr each line's expense/asset account, Dr PPN
  Masukan, Cr AP; payment Dr AP `amount + wht` / Cr cash `amount` / Cr Utang PPh 23 or 4(2) `wht`.
- Missing account mapping → error `account_mapping_missing`.

Draft totals are computed in TypeScript with `money.ts` and stored; `post_*` re-checks that the
lines add up to `subtotal`.

### Endpoints (base `/functions/v1/finance/tenants/:tenantId`)

Ledger (`ledger.ts`):

| Method & path | Permission |
| --- | --- |
| `POST /setup` (seed COA + mapping, idempotent) | `finance.accounts.manage` |
| `GET /settings`, `PATCH /settings` (account mapping) | read / `finance.accounts.manage` |
| `GET /accounts` (`?type&active`), `POST /accounts`, `PATCH /accounts/:id`, `DELETE /accounts/:id` (409 `account_in_use` → deactivate instead) | `finance.accounts.read` / `.manage` |
| `GET /fiscal-years`, `POST /fiscal-years` `{name,start_date,end_date}`, `PATCH /fiscal-years/:id` `{name?,status?}` (409 `fiscal_year_overlap`) | `finance.journals.read` / `finance.periods.manage` |
| `GET /journals` (`?from&to&status&source_type&page`), `GET /journals/:id` (with lines) | `finance.journals.read` |
| `POST /journals` `{date, memo, lines:[{account_id, debit, credit, memo?}]}` (DRAFT), `PATCH /journals/:id`, `DELETE /journals/:id` (DRAFT, MANUAL only), `POST /journals/:id/post`, `POST /journals/:id/void` `{date}` | `finance.journals.manage` |
| `GET /reports/trial-balance?from&to` → `{ items:[{account, opening, debit, credit, closing}] }` | `finance.reports.read` |
| `GET /reports/general-ledger?account_id&from&to` → opening balance + lines with running balance | `finance.reports.read` |
| `GET /reports/balance-sheet?as_of` → assets, liabilities, equity: `current_profit` from the start of the fiscal year containing `as_of` (calendar year if none, given as `current_profit_from`), earlier profit as `retained_profit` | `finance.reports.read` |
| `GET /reports/profit-loss?from&to` → revenue, expense, net | `finance.reports.read` |

Reports use POSTED and VOID entries' lines both (a VOID entry and its REVERSAL cancel out) — i.e.
every entry that is not DRAFT. Error codes from SQL: `journal_unbalanced`, `journal_too_few_lines`,
`period_closed` (no OPEN fiscal year covers the date), `account_inactive`, `not_draft`.

Documents (`documents.ts`):

| Method & path | Permission |
| --- | --- |
| `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/:id` (`?kind&q`) | `finance.contacts.read` / `.manage` |
| `GET /invoices` (`?status&contact_id&from&to&page`), `GET /invoices/:id` (lines + payments) | `finance.invoices.read` |
| `POST /invoices` `{contact_id, date, due_date, ppn_mode, wht_type, wht_rate, memo, lines:[{description, qty, unit_price, account_id}]}`, `PATCH /invoices/:id` (DRAFT), `DELETE /invoices/:id` (DRAFT), `POST /invoices/:id/post`, `POST /invoices/:id/void` `{date}` | `finance.invoices.manage` |
| `POST /invoices/:id/payments` `{date, amount, wht_amount, cash_account_id}` | `finance.payments.manage` |
| `POST /invoices/:id/payments/:paymentId/void` `{date?}` → the full document | `finance.payments.manage` |
| same set under `/bills` (body adds `vendor_ref`) | `finance.bills.read` / `.manage`, payments `finance.payments.manage` |

Tax (`tax.ts`), read-only over invoices, bills and payments:

| Method & path | Permission | Response |
| --- | --- | --- |
| `GET /tax/presets` | `finance.tax.read` | withholding presets above |
| `GET /tax/ppn?year&month` | `finance.tax.read` | `{ output: [{invoice_id, number, date, contact_name, npwp, dpp, ppn}], input: [...bills], total_output, total_input, net }` (net > 0 = kurang bayar). Documents by document `date`, status POSTED/PARTIAL/PAID. |
| `GET /tax/withholding?year&month&type=PPH23\|PPH4_2&side=withheld_from_us\|withheld_by_us` | `finance.tax.read` | rows per ACTIVE payment by payment `date`: `{payment_id, date, document_number, contact_name, npwp, nik, base (= payment wht_base), rate, amount}`; `withheld_from_us` = invoice payments, `withheld_by_us` = bill payments |
| `GET /tax/export/efaktur.csv?year&month` | `finance.tax.read` | `text/csv` of PPN keluaran rows for the Coretax Faktur import template |
| `GET /tax/export/bupot.csv?year&month&type` | `finance.tax.read` | `text/csv` of `withheld_by_us` rows for the Coretax Bupot Unifikasi template |

CSV columns follow the DJP Coretax Excel import templates as closely as the data allows; the README
must list the columns and state that they must be checked against the current DJP template. The
CSVs are intermediate files (Coretax itself imports its Excel/XML template with item rows). Cells
starting with `= + - @`, tab or CR are prefixed with `'`. Voiding a document from a filed month
removes it from that month's recap and needs a pembetulan.

Every SQL function is revoked from `public`, `anon` and `authenticated` in both projects.

## Web app (`spend/src`)

- `src/lib/services.ts`: `tenantUrl`, `financeUrl` from env; `tenantEnabled = !!tenantUrl`,
  `financeEnabled = tenantEnabled && !!financeUrl`; `serviceFetch(base, fn, path, init)` →
  `${base}/functions/v1/${fn}${path}` with `Authorization: Bearer <current Supabase session token>`,
  JSON body, throws `Error(<error code>)` on non-2xx.
- `src/features/tenant/`: tenant store (zustand, active tenant id persisted in localStorage under
  `spend_active_tenant`), `useTenantAccess()` → `{ tenants, active, can(permission) }` from `GET /me`;
  tenant switcher in the sidebar (Personal = no tenant); create tenant; invitation accept/decline;
  page `/tenant/settings` with tabs **General**, **Members** (invite, change role, remove),
  **Roles & Access** (roles list + permission matrix per role).
- `src/features/finance/`: pages under `/finance/*` — overview/setup, accounts, fiscal years,
  journals, reports, contacts, invoices, bills, tax. Hidden unless `financeEnabled` and an active
  tenant; each nav item and action is hidden without its permission.
- Follow the existing feature layout (`view/ components/ hooks/ query/ i18n/ test/ index.ts`),
  shadcn components in `src/components/ui`, i18n keys for every string in both `en` and `id`.
