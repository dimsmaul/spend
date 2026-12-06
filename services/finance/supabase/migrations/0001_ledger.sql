-- Finance service, part 1: chart of accounts, fiscal years and the general ledger.
-- Every table has RLS enabled and no policies: only the service key reaches it.
-- Errors are raised with the contract's code as the exact message (e.g. 'journal_unbalanced').

create table finance_settings (
  tenant_id uuid primary key,
  ar_account_id uuid,
  ap_account_id uuid,
  ppn_output_account_id uuid,
  ppn_input_account_id uuid,
  pph23_prepaid_account_id uuid,
  pph23_payable_account_id uuid,
  pph42_prepaid_account_id uuid,
  pph42_payable_account_id uuid,
  retained_earnings_account_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  code text not null check (length(btrim(code)) > 0),
  name text not null check (length(btrim(name)) > 0),
  type text not null check (type in ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  parent_id uuid references accounts (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);

-- The mapping points at accounts; an account in use cannot be deleted (23503), deactivate it.
alter table finance_settings
  add foreign key (ar_account_id) references accounts (id),
  add foreign key (ap_account_id) references accounts (id),
  add foreign key (ppn_output_account_id) references accounts (id),
  add foreign key (ppn_input_account_id) references accounts (id),
  add foreign key (pph23_prepaid_account_id) references accounts (id),
  add foreign key (pph23_payable_account_id) references accounts (id),
  add foreign key (pph42_prepaid_account_id) references accounts (id),
  add foreign key (pph42_payable_account_id) references accounts (id),
  add foreign key (retained_earnings_account_id) references accounts (id);

create table fiscal_years (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  name text not null check (length(btrim(name)) > 0),
  start_date date not null,
  end_date date not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  created_at timestamptz not null default now(),
  check (start_date < end_date)
);
create index fiscal_years_tenant_idx on fiscal_years (tenant_id, start_date);

create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  number text,
  date date not null,
  memo text,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'POSTED', 'VOID')),
  source_type text not null default 'MANUAL'
    check (source_type in ('MANUAL', 'INVOICE', 'INVOICE_PAYMENT', 'BILL', 'BILL_PAYMENT', 'REVERSAL')),
  source_id uuid,
  reversal_of uuid references journal_entries (id),
  created_by uuid,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index journal_entries_number_idx on journal_entries (tenant_id, number) where number is not null;
create index journal_entries_date_idx on journal_entries (tenant_id, date);
create index journal_entries_source_idx on journal_entries (tenant_id, source_type, source_id);

create table journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references journal_entries (id) on delete cascade,
  tenant_id uuid not null,
  line_no int not null,
  account_id uuid not null references accounts (id),
  debit numeric(18, 2) not null default 0 check (debit >= 0),
  credit numeric(18, 2) not null default 0 check (credit >= 0),
  memo text,
  check ((debit > 0) <> (credit > 0))
);
create index journal_lines_entry_idx on journal_lines (entry_id);
create index journal_lines_account_idx on journal_lines (tenant_id, account_id);

create table document_counters (
  tenant_id uuid not null,
  prefix text not null,
  year int not null,
  last int not null default 0,
  primary key (tenant_id, prefix, year)
);

alter table finance_settings enable row level security;
alter table accounts enable row level security;
alter table fiscal_years enable row level security;
alter table journal_entries enable row level security;
alter table journal_lines enable row level security;
alter table document_counters enable row level security;

-- ---------------------------------------------------------------- triggers

create function fiscal_year_no_overlap() returns trigger language plpgsql as $$
begin
  -- serialise per tenant, so two concurrent inserts cannot both pass the check below
  perform pg_advisory_xact_lock(hashtext(new.tenant_id::text));
  if exists (
    select 1 from fiscal_years f
    where f.tenant_id = new.tenant_id and f.id <> new.id
      and f.start_date <= new.end_date and new.start_date <= f.end_date
  ) then
    raise exception 'fiscal_year_overlap';
  end if;
  return new;
end $$;
create trigger fiscal_years_no_overlap before insert or update on fiscal_years
  for each row execute function fiscal_year_no_overlap();

-- A POSTED entry may only become VOID; a VOID entry never changes; only DRAFTs are deleted.
create function journal_entry_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'DRAFT' then raise exception 'journal_immutable'; end if;
    return old;
  end if;
  if old.status = 'VOID' then raise exception 'journal_immutable'; end if;
  if old.status = 'POSTED' then
    if new.status <> 'VOID'
       or new.tenant_id is distinct from old.tenant_id or new.number is distinct from old.number
       or new.date is distinct from old.date or new.memo is distinct from old.memo
       or new.source_type is distinct from old.source_type or new.source_id is distinct from old.source_id
       or new.reversal_of is distinct from old.reversal_of then
      raise exception 'journal_immutable';
    end if;
  end if;
  return new;
end $$;
create trigger journal_entries_guard before update or delete on journal_entries
  for each row execute function journal_entry_guard();

create function journal_line_guard() returns trigger language plpgsql as $$
declare v_status text;
begin
  select status into v_status from journal_entries
    where id = case when tg_op = 'INSERT' then new.entry_id else old.entry_id end;
  -- no row: the entry itself is being deleted (cascade), which the entry guard already allowed
  if v_status is not null and v_status <> 'DRAFT' then raise exception 'journal_immutable'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger journal_lines_guard before insert or update or delete on journal_lines
  for each row execute function journal_line_guard();

-- ---------------------------------------------------------------- numbering

create function next_number(p_tenant uuid, p_prefix text, p_year int) returns text
language plpgsql as $$
declare v_last int;
begin
  -- the upsert takes a row lock, so concurrent callers get distinct numbers
  insert into document_counters (tenant_id, prefix, year, last) values (p_tenant, p_prefix, p_year, 1)
  on conflict (tenant_id, prefix, year) do update set last = document_counters.last + 1
  returning last into v_last;
  return p_prefix || '-' || p_year || '-' || lpad(v_last::text, 4, '0');
end $$;

-- ---------------------------------------------------------------- journals

-- p_lines: [{account_id, debit, credit, memo}]
create function insert_journal_lines(p_entry uuid, p_tenant uuid, p_lines jsonb) returns void
language plpgsql as $$
begin
  insert into journal_lines (entry_id, tenant_id, line_no, account_id, debit, credit, memo)
  select p_entry, p_tenant, l.n, (l.j ->> 'account_id')::uuid,
         coalesce((l.j ->> 'debit')::numeric, 0), coalesce((l.j ->> 'credit')::numeric, 0), l.j ->> 'memo'
  from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as l(j, n);
end $$;

create function create_draft_journal(
  p_tenant uuid, p_date date, p_memo text, p_source_type text, p_source_id uuid, p_lines jsonb, p_user uuid
) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into journal_entries (tenant_id, date, memo, source_type, source_id, created_by)
  values (p_tenant, p_date, p_memo, p_source_type, p_source_id, p_user) returning id into v_id;
  perform insert_journal_lines(v_id, p_tenant, p_lines);
  return v_id;
end $$;

-- Replaces date, memo and (when given) all lines of a DRAFT entry.
create function save_draft_journal(
  p_tenant uuid, p_entry_id uuid, p_date date, p_memo text, p_lines jsonb
) returns void language plpgsql as $$
declare v_status text;
begin
  select status into v_status from journal_entries where id = p_entry_id and tenant_id = p_tenant for update;
  if v_status is null then raise exception 'not_found'; end if;
  if v_status <> 'DRAFT' then raise exception 'not_draft'; end if;
  update journal_entries set date = p_date, memo = p_memo, updated_at = now() where id = p_entry_id;
  if p_lines is not null then
    delete from journal_lines where entry_id = p_entry_id;
    perform insert_journal_lines(p_entry_id, p_tenant, p_lines);
  end if;
end $$;

create function post_journal(p_entry_id uuid, p_user uuid) returns void
language plpgsql as $$
declare
  e journal_entries;
  v_count int; v_debit numeric; v_credit numeric;
begin
  select * into e from journal_entries where id = p_entry_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status <> 'DRAFT' then raise exception 'not_draft'; end if;

  select count(*), coalesce(sum(debit), 0), coalesce(sum(credit), 0) into v_count, v_debit, v_credit
    from journal_lines where entry_id = e.id;
  if v_count < 2 then raise exception 'journal_too_few_lines'; end if;
  if v_debit <> v_credit or v_debit <= 0 then raise exception 'journal_unbalanced'; end if;

  if exists (
    select 1 from journal_lines l left join accounts a on a.id = l.account_id and a.tenant_id = e.tenant_id
    where l.entry_id = e.id and a.id is null
  ) then raise exception 'account_not_found'; end if;
  if exists (
    select 1 from journal_lines l join accounts a on a.id = l.account_id
    where l.entry_id = e.id and not a.is_active
  ) then raise exception 'account_inactive'; end if;

  if not exists (
    select 1 from fiscal_years f
    where f.tenant_id = e.tenant_id and f.status = 'OPEN' and e.date between f.start_date and f.end_date
  ) then raise exception 'period_closed'; end if;

  update journal_entries
     set status = 'POSTED', number = next_number(e.tenant_id, 'JV', extract(year from e.date)::int),
         posted_at = now(), created_by = coalesce(created_by, p_user), updated_at = now()
   where id = e.id;
end $$;

create function create_posted_journal(
  p_tenant uuid, p_date date, p_memo text, p_source_type text, p_source_id uuid, p_lines jsonb, p_user uuid
) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  v_id := create_draft_journal(p_tenant, p_date, p_memo, p_source_type, p_source_id, p_lines, p_user);
  perform post_journal(v_id, p_user);
  return v_id;
end $$;

-- Posts a REVERSAL (debit and credit swapped) dated p_date and marks the original VOID.
create function reverse_journal(p_entry_id uuid, p_date date, p_user uuid) returns uuid
language plpgsql as $$
declare
  e journal_entries;
  v_id uuid;
begin
  select * into e from journal_entries where id = p_entry_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status <> 'POSTED' then raise exception 'not_posted'; end if;

  insert into journal_entries (tenant_id, date, memo, source_type, source_id, reversal_of, created_by)
  values (e.tenant_id, p_date, 'Reversal of ' || e.number, 'REVERSAL', e.id, e.id, p_user)
  returning id into v_id;
  insert into journal_lines (entry_id, tenant_id, line_no, account_id, debit, credit, memo)
  select v_id, tenant_id, line_no, account_id, credit, debit, memo from journal_lines where entry_id = e.id;
  perform post_journal(v_id, p_user);

  update journal_entries set status = 'VOID', updated_at = now() where id = e.id;
  return v_id;
end $$;

-- ---------------------------------------------------------------- reports
-- Every entry that is not DRAFT counts (a VOID entry and its REVERSAL cancel out).
-- Balances are debit minus credit (debit positive). p_from / p_to may be null (open ended).

create function report_trial_balance(p_tenant uuid, p_from date, p_to date)
returns table (account_id uuid, code text, name text, type text,
               opening numeric, debit numeric, credit numeric, closing numeric)
language sql stable as $$
  select a.id, a.code, a.name, a.type,
         coalesce(sum(l.debit - l.credit) filter (where p_from is not null and e.date < p_from), 0),
         coalesce(sum(l.debit) filter (where p_from is null or e.date >= p_from), 0),
         coalesce(sum(l.credit) filter (where p_from is null or e.date >= p_from), 0),
         coalesce(sum(l.debit - l.credit), 0)
  from accounts a
  join journal_lines l on l.account_id = a.id
  join journal_entries e on e.id = l.entry_id and e.status <> 'DRAFT'
  where a.tenant_id = p_tenant and (p_to is null or e.date <= p_to)
  group by a.id, a.code, a.name, a.type
  order by a.code
$$;

create function report_general_ledger(p_tenant uuid, p_account uuid, p_from date, p_to date)
returns jsonb language sql stable as $$
  with base as (
    select e.id as entry_id, e.number, e.date, e.memo as entry_memo, l.memo, l.debit, l.credit,
           e.created_at, l.line_no
    from journal_lines l join journal_entries e on e.id = l.entry_id and e.status <> 'DRAFT'
    where l.tenant_id = p_tenant and l.account_id = p_account and (p_to is null or e.date <= p_to)
  ), opening as (
    select coalesce(sum(debit - credit), 0) as amount from base where p_from is not null and date < p_from
  ), inrange as (
    select *, (select amount from opening) + sum(debit - credit)
             over (order by date, created_at, entry_id, line_no) as balance
    from base where p_from is null or date >= p_from
  )
  select jsonb_build_object(
    'opening', (select amount from opening),
    'items', coalesce((select jsonb_agg(to_jsonb(r) order by r.date, r.created_at, r.entry_id, r.line_no)
                       from (select entry_id, number, date, entry_memo, memo, debit, credit, balance,
                                    created_at, line_no from inrange) r), '[]'::jsonb))
$$;

-- ---------------------------------------------------------------- starter chart of accounts

create function seed_chart_of_accounts(p_tenant uuid) returns void
language plpgsql as $$
begin
  insert into accounts (tenant_id, code, name, type) values
    (p_tenant, '1-1100', 'Kas', 'ASSET'),
    (p_tenant, '1-1200', 'Bank', 'ASSET'),
    (p_tenant, '1-1300', 'Piutang Usaha', 'ASSET'),
    (p_tenant, '1-1400', 'PPN Masukan', 'ASSET'),
    (p_tenant, '1-1500', 'PPh 23 Dibayar Dimuka', 'ASSET'),
    (p_tenant, '1-1510', 'PPh 4(2) Dibayar Dimuka', 'ASSET'),
    (p_tenant, '1-1600', 'Persediaan', 'ASSET'),
    (p_tenant, '1-1700', 'Uang Muka dan Biaya Dibayar Dimuka', 'ASSET'),
    (p_tenant, '1-2100', 'Aset Tetap', 'ASSET'),
    (p_tenant, '1-2190', 'Akumulasi Penyusutan', 'ASSET'),
    (p_tenant, '2-1100', 'Utang Usaha', 'LIABILITY'),
    (p_tenant, '2-1200', 'PPN Keluaran', 'LIABILITY'),
    (p_tenant, '2-1300', 'Utang PPh 23', 'LIABILITY'),
    (p_tenant, '2-1310', 'Utang PPh 4(2)', 'LIABILITY'),
    (p_tenant, '2-1320', 'Utang PPh 21', 'LIABILITY'),
    (p_tenant, '2-1400', 'Utang Gaji', 'LIABILITY'),
    (p_tenant, '2-1500', 'Pendapatan Diterima Dimuka', 'LIABILITY'),
    (p_tenant, '2-2100', 'Utang Bank', 'LIABILITY'),
    (p_tenant, '3-1000', 'Modal', 'EQUITY'),
    (p_tenant, '3-2000', 'Laba Ditahan', 'EQUITY'),
    (p_tenant, '3-3000', 'Prive / Dividen', 'EQUITY'),
    (p_tenant, '4-1000', 'Pendapatan Usaha', 'REVENUE'),
    (p_tenant, '4-2000', 'Pendapatan Lain-lain', 'REVENUE'),
    (p_tenant, '5-1000', 'Harga Pokok Penjualan', 'EXPENSE'),
    (p_tenant, '6-1000', 'Beban Operasional', 'EXPENSE'),
    (p_tenant, '6-1100', 'Beban Gaji', 'EXPENSE'),
    (p_tenant, '6-1200', 'Beban Sewa', 'EXPENSE'),
    (p_tenant, '6-1300', 'Beban Listrik, Air dan Telepon', 'EXPENSE'),
    (p_tenant, '6-1400', 'Beban Pemasaran', 'EXPENSE'),
    (p_tenant, '6-1500', 'Beban Perlengkapan Kantor', 'EXPENSE'),
    (p_tenant, '6-1600', 'Beban Jasa Profesional', 'EXPENSE'),
    (p_tenant, '6-1700', 'Beban Penyusutan', 'EXPENSE'),
    (p_tenant, '6-1800', 'Beban Pajak', 'EXPENSE'),
    (p_tenant, '7-1000', 'Beban Bank dan Bunga', 'EXPENSE'),
    (p_tenant, '7-2000', 'Beban Lain-lain', 'EXPENSE')
  on conflict (tenant_id, code) do nothing;

  -- Fills only the mapping entries that are still empty, so a changed mapping survives a re-run.
  insert into finance_settings (tenant_id) values (p_tenant) on conflict (tenant_id) do nothing;
  update finance_settings s set
    ar_account_id = coalesce(s.ar_account_id, (select id from accounts where tenant_id = p_tenant and code = '1-1300')),
    ap_account_id = coalesce(s.ap_account_id, (select id from accounts where tenant_id = p_tenant and code = '2-1100')),
    ppn_output_account_id = coalesce(s.ppn_output_account_id, (select id from accounts where tenant_id = p_tenant and code = '2-1200')),
    ppn_input_account_id = coalesce(s.ppn_input_account_id, (select id from accounts where tenant_id = p_tenant and code = '1-1400')),
    pph23_prepaid_account_id = coalesce(s.pph23_prepaid_account_id, (select id from accounts where tenant_id = p_tenant and code = '1-1500')),
    pph23_payable_account_id = coalesce(s.pph23_payable_account_id, (select id from accounts where tenant_id = p_tenant and code = '2-1300')),
    pph42_prepaid_account_id = coalesce(s.pph42_prepaid_account_id, (select id from accounts where tenant_id = p_tenant and code = '1-1510')),
    pph42_payable_account_id = coalesce(s.pph42_payable_account_id, (select id from accounts where tenant_id = p_tenant and code = '2-1310')),
    retained_earnings_account_id = coalesce(s.retained_earnings_account_id, (select id from accounts where tenant_id = p_tenant and code = '3-2000')),
    updated_at = now()
  where s.tenant_id = p_tenant;
end $$;

-- ---------------------------------------------------------------- privileges
-- Only the service key (service_role) calls these; PostgREST must not expose them to anon or
-- authenticated users. The role check keeps the file runnable where those roles do not exist (pglite).
revoke execute on function
  fiscal_year_no_overlap(), journal_entry_guard(), journal_line_guard(),
  next_number(uuid, text, int), insert_journal_lines(uuid, uuid, jsonb),
  create_draft_journal(uuid, date, text, text, uuid, jsonb, uuid),
  save_draft_journal(uuid, uuid, date, text, jsonb), post_journal(uuid, uuid),
  create_posted_journal(uuid, date, text, text, uuid, jsonb, uuid), reverse_journal(uuid, date, uuid),
  report_trial_balance(uuid, date, date), report_general_ledger(uuid, uuid, date, date),
  seed_chart_of_accounts(uuid)
from public;

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke execute on function
        fiscal_year_no_overlap(), journal_entry_guard(), journal_line_guard(),
        next_number(uuid, text, int), insert_journal_lines(uuid, uuid, jsonb),
        create_draft_journal(uuid, date, text, text, uuid, jsonb, uuid),
        save_draft_journal(uuid, uuid, date, text, jsonb), post_journal(uuid, uuid),
        create_posted_journal(uuid, date, text, text, uuid, jsonb, uuid), reverse_journal(uuid, date, uuid),
        report_trial_balance(uuid, date, date), report_general_ledger(uuid, uuid, date, date),
        seed_chart_of_accounts(uuid) from %I', r);
    end if;
  end loop;
end $$;
