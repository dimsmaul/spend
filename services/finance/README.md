# Finance service

Company bookkeeping for Spend: chart of accounts, fiscal years, journals and reports (this part),
then invoices/bills and Indonesian tax (next parts). Its own Supabase project (database + one Edge
Function, `finance`). It has no users of its own: for every request it asks the tenant service what
the caller may do (`GET {TENANT_SERVICE_URL}/tenants/:id/access`, forwarding the caller's
`Authorization`). Contract and endpoint list: [`../CONTRACT.md`](../CONTRACT.md).

## Secrets

| Secret | Value |
| --- | --- |
| `TENANT_SERVICE_URL` | e.g. `https://<tenant-ref>.supabase.co/functions/v1/tenant`. Missing: every route answers `503 finance_disabled`. |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are built in.

## Deploy

```sh
cd services/finance
supabase link --project-ref <finance-ref>
supabase db push                                   # runs supabase/migrations/*.sql
supabase secrets set TENANT_SERVICE_URL=https://<tenant-ref>.supabase.co/functions/v1/tenant
supabase functions deploy finance --no-verify-jwt  # the token comes from another project
```

Then, once per company, call `POST /tenants/:tenantId/setup` (seeds the chart of accounts and the
account mapping) and create a fiscal year; nothing can be posted outside an OPEN fiscal year.

## Tests

`bun test services/finance` from the repo root. SQL tests run the migrations in `@electric-sql/pglite`.

## Code layout (`supabase/functions/finance/`)

| File | Role |
| --- | --- |
| `index.ts` | Deno entry only |
| `handler.ts` | CORS, `finance_disabled`, router, access check, permission check, SQL error mapping (`SQL_ERRORS`) |
| `route.ts` | `Route`, `Ctx`, response helpers (`reply`, `fail`, `csv`), `HttpError`, validators |
| `db.ts` | PostgREST/RPC client, scoped to the tenant |
| `money.ts` | contract maths and `WHT_PRESETS` |
| `ledger.ts` | accounts, settings, fiscal years, journals, reports |
| `documents.ts`, `tax.ts` | empty `routes: Route[]` for the next tasks |

### Adding routes (documents.ts, tax.ts)

Export `routes: Route[]`; `handler.ts` already includes both files. A route is a method, a pattern
relative to `/tenants/:tenantId`, one permission key, and `run(ctx)`:

```ts
import { reply, uuid, date, type Route } from "./route.ts";

export const routes: Route[] = [
  {
    method: "POST",
    pattern: "/invoices/:id/post",
    permission: "finance.invoices.manage",
    async run({ db, params, tenantId, user }) {
      await db.rpc("post_invoice", { p_id: uuid(params.id), p_user: user.user_id });
      return reply(200, await db.one("invoices", { where: { id: params.id } })); // or just return the object
    },
  },
];
```

- By the time `run` is called the caller is authenticated, is a member of `tenantId`, holds
  `permission`, and `body` is parsed JSON (`{}` if none).
- `ctx.db` filters every select/update/remove by `tenant_id` and fills it in on insert/upsert.
  `db.rpc` is not scoped: pass `tenantId` as the SQL function's argument and have the function check it.
- Return a plain value (sent as 200 JSON) or a `Response` (`reply(201, …)`, `csv(text, "x.csv")`).
  Refuse with `throw new HttpError(409, "some_code")` or a validator (`uuid`, `date`, `text`,
  `money`, `oneOf`, `optText`, all throw 400).
- A SQL function signals errors with `raise exception '<snake_case_code>'`. `handler.ts` passes the
  message through as `{ error }` with status 409 unless `SQL_ERRORS` lists another status; add new
  codes there. SQLSTATE 23505 becomes `duplicate`, 23503 `in_use`, 23514/22P02 `invalid_input`.
- New migrations go in `supabase/migrations/NNNN_*.sql` (RLS on, no policies). To test them, load
  `0001_ledger.sql` and then the new file in pglite, as `test/ledger-sql.test.ts` does.

## Ledger notes

- Reports use every non-DRAFT entry (VOID entries and their REVERSAL cancel out). Balances in the
  trial balance are debit minus credit (debit positive). The balance sheet shows liabilities and
  equity as positive numbers. There are no year-end closing entries, so profit is computed:
  `equity.current_profit` is revenue minus expense from `equity.current_profit_from` (the start of the
  fiscal year containing `as_of`, else Jan 1 of its year) to `as_of`; `equity.retained_profit` is the
  profit before that date, shown next to the balance of the retained-earnings account.
- Line amounts are `qty x unit_price` computed in integers and rounded half-up to the sen. Amounts
  above 9999999999999999.99 are refused (`invalid_amount`). Changing an account's `type` once it has
  journal lines is `409 account_in_use`; a parent that would make a loop is `400 invalid_parent`.
- Journal numbers are `JV-<year of the entry date>-NNNN`, per company.
- Manual journals only: `POST/PATCH/DELETE /journals` and `/post` and `/void` refuse entries made by
  invoices or bills (`not_manual`); those are voided through their document.

## Documents

Migration `0002_documents.sql`; routes in `documents.ts` (invoices and bills share one config).

**Endpoints** (under `/tenants/:tenantId`)

| Path | Notes |
| --- | --- |
| `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/:id` | `?kind&q&active&page`. `kind=CUSTOMER` also returns `BOTH` (same for `VENDOR`). DELETE of a contact that has invoices/bills: `409 contact_in_use`, deactivate with `PATCH {is_active:false}`. |
| `GET /invoices`, `GET /bills` | `?status&contact_id&from&to&page&page_size` (from/to on document `date`), newest first, each item has `contact: {id,name}` |
| `GET /invoices/:id` | document + `contact`, `lines[]`, `payments[]` (each payment has `status` ACTIVE\|VOID, `wht_base`, `voided_at`, `reversal_entry_id`) |
| `POST /invoices`, `PATCH /invoices/:id` | creates / edits a DRAFT. Totals (`subtotal, dpp, ppn, total, wht_amount`) are computed server-side with `money.ts`; PATCH merges the given fields over the draft and replaces the lines when `lines` is sent. `due_date` defaults to `date`, `wht_rate` is a fraction (0.02) and is ignored when `wht_type` is `NONE`. `wht_preset` (optional, a `WHT_PRESETS` key, else 400; stored as null when `wht_type` is `NONE`) is only a label: `wht_type` / `wht_rate` stay authoritative. Header and lines are written by the SQL function `save_document` in one transaction (a concurrent post makes it `409 not_draft`, nothing is half-saved). |
| `DELETE /invoices/:id` | DRAFT only (`409 not_draft`) |
| `POST /invoices/:id/post` | DRAFT to POSTED, assigns the number, posts the journal; returns the document |
| `POST /invoices/:id/void` `{date?}` | POSTED without ACTIVE payments only (`409 has_payments`); date defaults to today |
| `POST /invoices/:id/payments` `{date, amount, wht_amount?, cash_account_id}` | returns the payment row (201) |
| `POST /invoices/:id/payments/:paymentId/void` `{date?}` | `finance.payments.manage`. Reverses the payment's journal on `date` (default today), takes it off `paid_amount` / `wht_settled`, recomputes the status (POSTED, PARTIAL or PAID), marks the payment `VOID`; returns the full document. Voiding a VOID payment: `409 payment_voided`. |
| the same set under `/bills` | body also takes `vendor_ref` |

Contacts: `npwp` / `nik` are stored as digits only (`.`, `-` and spaces stripped, empty becomes null); NPWP
must be 15 or 16 digits (`400 invalid_npwp`), NIK 16 digits (`400 invalid_nik`).

Draft guards (SQL triggers, like the ledger's `journal_line_guard`): lines, and the contact, dates, PPN and
withholding fields of an invoice or bill, can only change while it is a DRAFT (`not_draft`). Status, number,
journal, `paid_amount`, `wht_settled` and `memo` are what the post/pay/void functions still update.

Errors besides the usual ones: `contact_not_found`, `contact_kind_mismatch` (invoice needs CUSTOMER/BOTH,
bill VENDOR/BOTH), `account_not_found`, `account_inactive`, `invalid_lines`, `invalid_qty`, `invalid_rate`,
`invalid_due_date`, `document_empty`, `document_inconsistent` (lines do not add up to `subtotal`),
`not_payable` (payment on a DRAFT/VOID/PAID document), `payment_exceeds_outstanding`, `invalid_amount`,
`wht_not_allowed` (withholding on a document whose `wht_type` is `NONE`), `wht_exceeds_document` (409,
`wht_settled + wht_amount` of the payment above the document's `wht_amount`), `payment_voided` (409),
`invalid_cash_account` (400: must be an active ASSET account of the company and not one of the mapped
control accounts in `finance_settings`; an inactive one is `account_inactive`), `invalid_npwp`, `invalid_nik`,
`account_mapping_missing`, `period_closed`.

**Journals** (all through `create_posted_journal`, dated as shown; zero amounts are left out)

| Action | Journal |
| --- | --- |
| post invoice (document date) | Dr Piutang `total` / Cr each line's account `amount` / Cr PPN Keluaran `ppn` |
| pay invoice (payment date) | Dr cash `amount` / Dr PPh 23 or PPh 4(2) Dibayar Dimuka `wht` / Cr Piutang `amount + wht` |
| post bill | Dr each line's account `amount` / Dr PPN Masukan `ppn` / Cr Utang Usaha `total` |
| pay bill | Dr Utang Usaha `amount + wht` / Cr cash `amount` / Cr Utang PPh 23 or 4(2) `wht` |
| void (document or payment) | `reverse_journal` dated `date`; original entry VOID, the reversal is a `REVERSAL` entry |

PPh 23 or 4(2) accounts follow the document's `wht_type`. Numbers: `INV-YYYY-NNNN`, `BILL-YYYY-NNNN`
(year of the document date, numbered when posted). Entries carry `source_type` `INVOICE`,
`INVOICE_PAYMENT`, `BILL`, `BILL_PAYMENT`.

**Statuses**: `DRAFT` to `POSTED` (post) to `PARTIAL` (some paid) to `PAID`
(`paid_amount + wht_settled = total`), or `POSTED` to `VOID`. Outstanding = `total - paid_amount - wht_settled`;
each payment needs `amount + wht_amount > 0` and at most the outstanding. Withholding over all ACTIVE
payments may not exceed the document's `wht_amount` (`wht_exceeds_document`); it may be settled less.
Each payment stores `wht_base` = `round(subtotal * wht / document wht_amount, 2)` (0 without withholding);
the payment that completes the withholding takes the remainder, so the bases of a document's ACTIVE
payments add up to its `subtotal`. Voiding a payment (status `VOID`) gives its amounts back; after that
the document may be voided if no ACTIVE payment is left. The SQL functions are revoked from public, anon
and authenticated (only the service role calls them).

The SQL functions take an optional trailing `p_tenant`; the routes always pass it, so a document id from
another company answers `not_found`. Posting and paying lock the document row.

## Tax

Code: `tax.ts` (routes, month range), `tax-csv.ts` (pure CSV builders). Everything is read-only, permission
`finance.tax.read`. All of `year` (2000-2100) and `month` (1-12) are required where listed; errors are
`invalid_year` / `invalid_month` / 400.

| Endpoint | Response |
| --- | --- |
| `GET /tax/presets` | `{ items: WHT_PRESETS }`, each `{key, wht_type, label, rate, tax_object_code}` |
| `GET /tax/ppn?year&month` | `{ output: [{invoice_id, number, date, contact_name, npwp, dpp, ppn}], input: [{bill_id, ...}], total_output, total_input, net }` |
| `GET /tax/withholding?year&month&type=PPH23\|PPH4_2&side=withheld_from_us\|withheld_by_us` | `{ type, side, items: [{payment_id, date, document_number, contact_name, npwp, nik, base, rate, amount}], total }` |
| `GET /tax/export/efaktur.csv?year&month` | `text/csv`, `efaktur-YYYY-MM.csv` |
| `GET /tax/export/bupot.csv?year&month&type` | `text/csv`, `bupot-<type>-YYYY-MM.csv` |

Recap rules:

- PPN: invoices (output) and bills (input) whose document `date` is in the month, status POSTED, PARTIAL or
  PAID, `ppn_mode` not `NONE`. `net = total_output - total_input`; positive means kurang bayar. `dpp` is the
  document's stored `dpp` (already 11/12 for DPP nilai lain).
- Withholding: payments whose payment `date` is in the month with `wht_amount > 0`, joined to their document
  (invoice for `withheld_from_us`, bill for `withheld_by_us`) whose `wht_type = type`. VOID payments are
  skipped. `base` is the payment's `wht_base` (its share of the subtotal; the bases of one document's
  payments add up to the subtotal), `rate` the document's `wht_rate` (a fraction, 0.02 = 2%), `amount` the
  payment's `wht_amount`. Cash-based per payment. A payment voided after its month was filed disappears from
  that month's recap, and so does a voided document: correcting an already filed month needs a pembetulan.
- Lists are not paginated; PostgREST's `max-rows` (1000 by default) would cap a very busy month.

CSV format: UTF-8, comma separated, CRLF, RFC 4180 quoting, dates `DD/MM/YYYY`, amounts without thousand
separators (whole rupiah as integers, otherwise 2 decimals), rates in percent (`1.75`).

- e-Faktur keluaran: `Tanggal Faktur, Jenis Faktur, Kode Transaksi, Referensi, NPWP/NIK Pembeli, Nama Pembeli,
  Alamat Pembeli, DPP, DPP Nilai Lain, Tarif PPN, PPN`. Jenis Faktur is always `Normal`; Kode Transaksi `04` for
  `DPP_NILAI_LAIN` documents, `01` otherwise; `DPP` is the subtotal, `DPP Nilai Lain` the stored 11/12 dpp (`0`
  otherwise); Tarif PPN is `12`; buyer id is NPWP, else NIK.
- Bupot Unifikasi (always `withheld_by_us`): `Masa Pajak, Tahun Pajak, NPWP/NIK Penerima Penghasilan, Nama
  Penerima Penghasilan, Kode Objek Pajak, DPP, Tarif, PPh Dipotong, Dokumen Referensi, Tanggal Dokumen`.
  `Kode Objek Pajak` comes from the document's `wht_preset` (the preset's `tax_object_code`), blank when the
  document has no preset or the preset has no code.
- Any text cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'` so Excel shows it as text
  instead of running it as a formula.

`tax_object_code` values: `PPH23_JASA` is `24-104-14` and `PPH4_2_SEWA` is `28-409-01`; both were given or
recalled, not checked against the current DJP list, so verify them. `null` (blank column) for the dividen/
bunga/royalti/hadiah preset (one preset, several codes) and for all PPh 4(2) construction/consultancy presets
(code not known with confidence). Fill in or correct them in `WHT_PRESETS` (`money.ts`).

**These CSVs are intermediate files, not Coretax uploads.** The header strings and column order are our best
reading of the DJP Coretax templates and were not verified against the current official files (DJP changes
them). Coretax itself takes its own Excel/XML template with per-item rows, the seller's ID TKU and the buyer's
ID type (NPWP/NIK/passport), none of which are modelled here; map these columns onto the current template by
hand or by script before uploading. PPN is computed per document (on the subtotal or its 11/12 DPP), not per
item, so a template that wants PPN per item can differ by rounding. Voiding a document from an already filed
month removes it from that month's recap (it is no longer POSTED/PARTIAL/PAID): file a pembetulan for that month.

Out of scope: PPh 21 and payroll (see `services/README.md` "Soon").
