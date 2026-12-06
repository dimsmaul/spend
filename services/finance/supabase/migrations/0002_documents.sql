-- Finance service, part 2: contacts, sales invoices, purchase bills and payments.
-- RLS on, no policies. Errors are raised with the contract's code as the exact message.
-- The post/pay/void functions take an optional trailing p_tenant: when given, the document must
-- belong to it (else 'not_found'). Every other referenced row is checked against the document's tenant.

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kind text not null check (kind in ('CUSTOMER', 'VENDOR', 'BOTH')),
  name text not null check (length(btrim(name)) > 0),
  npwp text,
  nik text,
  address text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contacts_tenant_idx on contacts (tenant_id, name);

create table invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  number text,
  contact_id uuid not null references contacts (id),
  date date not null,
  due_date date not null,
  ppn_mode text not null default 'NONE' check (ppn_mode in ('NONE', 'DPP_NILAI_LAIN', 'FULL')),
  subtotal numeric(18, 2) not null default 0 check (subtotal >= 0),
  dpp numeric(18, 2) not null default 0 check (dpp >= 0),
  ppn numeric(18, 2) not null default 0 check (ppn >= 0),
  total numeric(18, 2) not null default 0 check (total >= 0),
  wht_type text not null default 'NONE' check (wht_type in ('NONE', 'PPH23', 'PPH4_2')),
  wht_rate numeric(7, 4) not null default 0 check (wht_rate >= 0 and wht_rate <= 1),
  wht_amount numeric(18, 2) not null default 0 check (wht_amount >= 0),
  wht_preset text,
  paid_amount numeric(18, 2) not null default 0 check (paid_amount >= 0),
  wht_settled numeric(18, 2) not null default 0 check (wht_settled >= 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'POSTED', 'PARTIAL', 'PAID', 'VOID')),
  journal_entry_id uuid references journal_entries (id),
  memo text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index invoices_number_idx on invoices (tenant_id, number) where number is not null;
create index invoices_list_idx on invoices (tenant_id, status, date);
create index invoices_contact_idx on invoices (contact_id);

create table invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices (id) on delete cascade,
  tenant_id uuid not null,
  line_no int not null,
  description text not null,
  qty numeric(18, 4) not null check (qty > 0),
  unit_price numeric(18, 2) not null check (unit_price >= 0),
  amount numeric(18, 2) not null check (amount >= 0),
  account_id uuid not null references accounts (id)
);
create index invoice_lines_invoice_idx on invoice_lines (invoice_id, line_no);

create table bills (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  number text,
  vendor_ref text,
  contact_id uuid not null references contacts (id),
  date date not null,
  due_date date not null,
  ppn_mode text not null default 'NONE' check (ppn_mode in ('NONE', 'DPP_NILAI_LAIN', 'FULL')),
  subtotal numeric(18, 2) not null default 0 check (subtotal >= 0),
  dpp numeric(18, 2) not null default 0 check (dpp >= 0),
  ppn numeric(18, 2) not null default 0 check (ppn >= 0),
  total numeric(18, 2) not null default 0 check (total >= 0),
  wht_type text not null default 'NONE' check (wht_type in ('NONE', 'PPH23', 'PPH4_2')),
  wht_rate numeric(7, 4) not null default 0 check (wht_rate >= 0 and wht_rate <= 1),
  wht_amount numeric(18, 2) not null default 0 check (wht_amount >= 0),
  wht_preset text,
  paid_amount numeric(18, 2) not null default 0 check (paid_amount >= 0),
  wht_settled numeric(18, 2) not null default 0 check (wht_settled >= 0),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'POSTED', 'PARTIAL', 'PAID', 'VOID')),
  journal_entry_id uuid references journal_entries (id),
  memo text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index bills_number_idx on bills (tenant_id, number) where number is not null;
create index bills_list_idx on bills (tenant_id, status, date);
create index bills_contact_idx on bills (contact_id);

create table bill_lines (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  tenant_id uuid not null,
  line_no int not null,
  description text not null,
  qty numeric(18, 4) not null check (qty > 0),
  unit_price numeric(18, 2) not null check (unit_price >= 0),
  amount numeric(18, 2) not null check (amount >= 0),
  account_id uuid not null references accounts (id)
);
create index bill_lines_bill_idx on bill_lines (bill_id, line_no);

create table payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  document_type text not null check (document_type in ('INVOICE', 'BILL')),
  document_id uuid not null,
  date date not null,
  amount numeric(18, 2) not null check (amount >= 0),
  wht_amount numeric(18, 2) not null default 0 check (wht_amount >= 0),
  wht_base numeric(18, 2) not null default 0 check (wht_base >= 0),
  cash_account_id uuid not null references accounts (id),
  journal_entry_id uuid references journal_entries (id),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'VOID')),
  voided_at timestamptz,
  reversal_entry_id uuid references journal_entries (id),
  created_by uuid,
  created_at timestamptz not null default now(),
  check (amount + wht_amount > 0)
);
create index payments_document_idx on payments (tenant_id, document_type, document_id);
create index payments_date_idx on payments (tenant_id, date);

alter table contacts enable row level security;
alter table invoices enable row level security;
alter table invoice_lines enable row level security;
alter table bills enable row level security;
alter table bill_lines enable row level security;
alter table payments enable row level security;

create trigger contacts_updated before update on contacts for each row execute function set_updated_at();
create trigger invoices_updated before update on invoices for each row execute function set_updated_at();
create trigger bills_updated before update on bills for each row execute function set_updated_at();

-- ---------------------------------------------------------------- draft guards
-- Lines and the money/contact/date fields of a document can only change while it is a DRAFT.
-- Status, number, journal, paid_amount, wht_settled and memo are what the post/pay/void functions touch.

create function document_guard() returns trigger language plpgsql as $$
begin
  if old.status <> 'DRAFT' and (
       new.contact_id is distinct from old.contact_id or new.date is distinct from old.date
    or new.due_date is distinct from old.due_date or new.ppn_mode is distinct from old.ppn_mode
    or new.subtotal is distinct from old.subtotal or new.dpp is distinct from old.dpp
    or new.ppn is distinct from old.ppn or new.total is distinct from old.total
    or new.wht_type is distinct from old.wht_type or new.wht_rate is distinct from old.wht_rate
    or new.wht_amount is distinct from old.wht_amount or new.wht_preset is distinct from old.wht_preset
  ) then raise exception 'not_draft'; end if;
  return new;
end $$;
create trigger invoices_guard before update on invoices for each row execute function document_guard();
create trigger bills_guard before update on bills for each row execute function document_guard();

create function invoice_line_guard() returns trigger language plpgsql as $$
declare v_status text;
begin
  select status into v_status from invoices
    where id = case when tg_op = 'INSERT' then new.invoice_id else old.invoice_id end;
  -- no row: the invoice itself is being deleted (cascade); only DRAFTs can be deleted
  if v_status is not null and v_status <> 'DRAFT' then raise exception 'not_draft'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger invoice_lines_guard before insert or update or delete on invoice_lines
  for each row execute function invoice_line_guard();

create function bill_line_guard() returns trigger language plpgsql as $$
declare v_status text;
begin
  select status into v_status from bills
    where id = case when tg_op = 'INSERT' then new.bill_id else old.bill_id end;
  if v_status is not null and v_status <> 'DRAFT' then raise exception 'not_draft'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger bill_lines_guard before insert or update or delete on bill_lines
  for each row execute function bill_line_guard();

-- ---------------------------------------------------------------- save draft
-- One transaction: lock the DRAFT (or create it), write the header, replace the lines.
-- p_header: contact_id, date, due_date, ppn_mode, subtotal, dpp, ppn, total, wht_type, wht_rate, wht_amount,
--           wht_preset, memo, vendor_ref (bills). p_lines: [{description, qty, unit_price, amount, account_id}].
-- Totals are computed by the caller (money.ts); post_* re-checks that they match the lines.

create function save_document(
  p_kind text, p_tenant uuid, p_id uuid, p_header jsonb, p_lines jsonb, p_user uuid
) returns uuid language plpgsql as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid()); v_status text; v_tenant uuid; v_ckind text; v_n int; v_found int; v_inactive int;
  v_kinds text[];
begin
  if p_kind not in ('INVOICE', 'BILL') or p_tenant is null then raise exception 'invalid_input'; end if;
  v_kinds := case p_kind when 'INVOICE' then array['CUSTOMER', 'BOTH'] else array['VENDOR', 'BOTH'] end;

  if p_id is not null then
    if p_kind = 'INVOICE' then select status, tenant_id into v_status, v_tenant from invoices where id = p_id for update;
    else select status, tenant_id into v_status, v_tenant from bills where id = p_id for update; end if;
    if v_tenant is null or v_tenant <> p_tenant then raise exception 'not_found'; end if;
    if v_status <> 'DRAFT' then raise exception 'not_draft'; end if;
  end if;

  select kind into v_ckind from contacts where id = (p_header ->> 'contact_id')::uuid and tenant_id = p_tenant;
  if v_ckind is null then raise exception 'contact_not_found'; end if;
  if not v_ckind = any (v_kinds) then raise exception 'contact_kind_mismatch'; end if;

  select count(distinct (j ->> 'account_id')::uuid) into v_n from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) j;
  select count(*), count(*) filter (where not is_active) into v_found, v_inactive
    from accounts where tenant_id = p_tenant
     and id in (select (j ->> 'account_id')::uuid from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) j);
  if v_found <> v_n then raise exception 'account_not_found'; end if;
  if v_inactive > 0 then raise exception 'account_inactive'; end if;

  if p_kind = 'INVOICE' then
    insert into invoices (id, tenant_id, created_by, contact_id, date, due_date, ppn_mode, subtotal, dpp, ppn, total,
                          wht_type, wht_rate, wht_amount, wht_preset, memo)
    select v_id, p_tenant, p_user, h.contact_id, h.date, h.due_date, h.ppn_mode, h.subtotal, h.dpp, h.ppn, h.total,
           h.wht_type, h.wht_rate, h.wht_amount, h.wht_preset, h.memo
    from jsonb_populate_record(null::invoices, p_header) h
    on conflict (id) do update set
      contact_id = excluded.contact_id, date = excluded.date, due_date = excluded.due_date, ppn_mode = excluded.ppn_mode,
      subtotal = excluded.subtotal, dpp = excluded.dpp, ppn = excluded.ppn, total = excluded.total,
      wht_type = excluded.wht_type, wht_rate = excluded.wht_rate, wht_amount = excluded.wht_amount,
      wht_preset = excluded.wht_preset, memo = excluded.memo;
    delete from invoice_lines where invoice_id = v_id;
    insert into invoice_lines (invoice_id, tenant_id, line_no, description, qty, unit_price, amount, account_id)
    select v_id, p_tenant, l.n, l.j ->> 'description', (l.j ->> 'qty')::numeric, (l.j ->> 'unit_price')::numeric,
           (l.j ->> 'amount')::numeric, (l.j ->> 'account_id')::uuid
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as l(j, n);
  else
    insert into bills (id, tenant_id, created_by, contact_id, date, due_date, ppn_mode, subtotal, dpp, ppn, total,
                       wht_type, wht_rate, wht_amount, wht_preset, memo, vendor_ref)
    select v_id, p_tenant, p_user, h.contact_id, h.date, h.due_date, h.ppn_mode, h.subtotal, h.dpp, h.ppn, h.total,
           h.wht_type, h.wht_rate, h.wht_amount, h.wht_preset, h.memo, h.vendor_ref
    from jsonb_populate_record(null::bills, p_header) h
    on conflict (id) do update set
      contact_id = excluded.contact_id, date = excluded.date, due_date = excluded.due_date, ppn_mode = excluded.ppn_mode,
      subtotal = excluded.subtotal, dpp = excluded.dpp, ppn = excluded.ppn, total = excluded.total,
      wht_type = excluded.wht_type, wht_rate = excluded.wht_rate, wht_amount = excluded.wht_amount,
      wht_preset = excluded.wht_preset, memo = excluded.memo, vendor_ref = excluded.vendor_ref;
    delete from bill_lines where bill_id = v_id;
    insert into bill_lines (bill_id, tenant_id, line_no, description, qty, unit_price, amount, account_id)
    select v_id, p_tenant, l.n, l.j ->> 'description', (l.j ->> 'qty')::numeric, (l.j ->> 'unit_price')::numeric,
           (l.j ->> 'amount')::numeric, (l.j ->> 'account_id')::uuid
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality as l(j, n);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- invoices

create function post_invoice(p_id uuid, p_user uuid, p_tenant uuid default null) returns void
language plpgsql as $$
declare
  d invoices; s finance_settings; v_kind text; v_n int; v_sum numeric; v_number text; v_lines jsonb; v_entry uuid;
begin
  select * into d from invoices where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status <> 'DRAFT' then raise exception 'not_draft'; end if;

  select kind into v_kind from contacts where id = d.contact_id and tenant_id = d.tenant_id;
  if v_kind is null then raise exception 'contact_not_found'; end if;
  if v_kind = 'VENDOR' then raise exception 'contact_kind_mismatch'; end if;

  select count(*), coalesce(sum(amount), 0) into v_n, v_sum from invoice_lines where invoice_id = d.id;
  if v_n = 0 or d.total <= 0 then raise exception 'document_empty'; end if;
  if v_sum <> d.subtotal or d.total <> d.subtotal + d.ppn then raise exception 'document_inconsistent'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
  if s.ar_account_id is null or (d.ppn > 0 and s.ppn_output_account_id is null) then
    raise exception 'account_mapping_missing';
  end if;

  v_lines := jsonb_build_array(jsonb_build_object('account_id', s.ar_account_id, 'debit', d.total, 'credit', 0))
    || coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'debit', 0, 'credit', amount, 'memo', description) order by line_no)
                 from invoice_lines where invoice_id = d.id and amount > 0), '[]'::jsonb);
  if d.ppn > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', s.ppn_output_account_id, 'debit', 0, 'credit', d.ppn, 'memo', 'PPN Keluaran'));
  end if;

  v_number := next_number(d.tenant_id, 'INV', extract(year from d.date)::int);
  v_entry := create_posted_journal(d.tenant_id, d.date, 'Invoice ' || v_number, 'INVOICE', d.id, v_lines, p_user);
  update invoices set status = 'POSTED', number = v_number, journal_entry_id = v_entry,
         created_by = coalesce(created_by, p_user) where id = d.id;
end $$;

create function pay_invoice(
  p_id uuid, p_date date, p_amount numeric, p_wht_amount numeric, p_cash_account_id uuid, p_user uuid,
  p_tenant uuid default null
) returns uuid language plpgsql as $$
declare
  d invoices; s finance_settings; v_type text; v_active boolean; v_wht_acc uuid; v_lines jsonb; v_entry uuid;
  v_pay uuid; v_paid numeric; v_settled numeric;
begin
  select * into d from invoices where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status not in ('POSTED', 'PARTIAL') then raise exception 'not_payable'; end if;
  if p_amount is null or p_wht_amount is null or p_date is null or p_amount < 0 or p_wht_amount < 0
     or p_amount + p_wht_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_wht_amount > 0 and d.wht_type = 'NONE' then raise exception 'wht_not_allowed'; end if;
  if d.wht_settled + p_wht_amount > d.wht_amount then raise exception 'wht_exceeds_document'; end if;
  if p_amount + p_wht_amount > d.total - d.paid_amount - d.wht_settled then
    raise exception 'payment_exceeds_outstanding';
  end if;

  select type, is_active into v_type, v_active from accounts where id = p_cash_account_id and tenant_id = d.tenant_id;
  if v_type is null then raise exception 'account_not_found'; end if;
  if not v_active then raise exception 'account_inactive'; end if;
  if v_type <> 'ASSET' then raise exception 'invalid_cash_account'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
  if p_cash_account_id in (s.ar_account_id, s.ap_account_id, s.ppn_output_account_id, s.ppn_input_account_id,
       s.pph23_prepaid_account_id, s.pph23_payable_account_id, s.pph42_prepaid_account_id, s.pph42_payable_account_id,
       s.retained_earnings_account_id) then
    raise exception 'invalid_cash_account';
  end if;
  v_wht_acc := case d.wht_type when 'PPH23' then s.pph23_prepaid_account_id when 'PPH4_2' then s.pph42_prepaid_account_id end;
  if s.ar_account_id is null or (p_wht_amount > 0 and v_wht_acc is null) then raise exception 'account_mapping_missing'; end if;

  v_lines := jsonb_build_array(jsonb_build_object('account_id', s.ar_account_id, 'debit', 0, 'credit', p_amount + p_wht_amount, 'memo', d.number));
  if p_amount > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', p_cash_account_id, 'debit', p_amount, 'credit', 0, 'memo', d.number));
  end if;
  if p_wht_amount > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', v_wht_acc, 'debit', p_wht_amount, 'credit', 0, 'memo', 'Potongan ' || d.number));
  end if;
  v_entry := create_posted_journal(d.tenant_id, p_date, 'Payment ' || d.number, 'INVOICE_PAYMENT', d.id, v_lines, p_user);

  -- wht_base: the share of the subtotal this payment withholds on; the payment that completes the
  -- withholding takes the remainder, so the bases of the active payments add up to the subtotal exactly
  insert into payments (tenant_id, document_type, document_id, date, amount, wht_amount, wht_base, cash_account_id, journal_entry_id, created_by)
  values (d.tenant_id, 'INVOICE', d.id, p_date, p_amount, p_wht_amount,
    case when p_wht_amount = 0 then 0
         when d.wht_settled + p_wht_amount = d.wht_amount then greatest(d.subtotal - coalesce((select sum(wht_base) from payments
           where document_type = 'INVOICE' and document_id = d.id and status = 'ACTIVE'), 0), 0)
         else round(d.subtotal * p_wht_amount / d.wht_amount, 2) end,
    p_cash_account_id, v_entry, p_user)
  returning id into v_pay;

  v_paid := d.paid_amount + p_amount;
  v_settled := d.wht_settled + p_wht_amount;
  update invoices set paid_amount = v_paid, wht_settled = v_settled,
         status = case when v_paid + v_settled >= d.total then 'PAID' else 'PARTIAL' end
   where id = d.id;
  return v_pay;
end $$;

create function void_invoice(p_id uuid, p_date date, p_user uuid, p_tenant uuid default null) returns void
language plpgsql as $$
declare d invoices;
begin
  select * into d from invoices where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status in ('PARTIAL', 'PAID')
     or exists (select 1 from payments where document_type = 'INVOICE' and document_id = d.id and status = 'ACTIVE') then
    raise exception 'has_payments';
  end if;
  if d.status <> 'POSTED' then raise exception 'not_posted'; end if;
  perform reverse_journal(d.journal_entry_id, p_date, p_user);
  update invoices set status = 'VOID' where id = d.id;
end $$;

-- ---------------------------------------------------------------- bills

create function post_bill(p_id uuid, p_user uuid, p_tenant uuid default null) returns void
language plpgsql as $$
declare
  d bills; s finance_settings; v_kind text; v_n int; v_sum numeric; v_number text; v_lines jsonb; v_entry uuid;
begin
  select * into d from bills where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status <> 'DRAFT' then raise exception 'not_draft'; end if;

  select kind into v_kind from contacts where id = d.contact_id and tenant_id = d.tenant_id;
  if v_kind is null then raise exception 'contact_not_found'; end if;
  if v_kind = 'CUSTOMER' then raise exception 'contact_kind_mismatch'; end if;

  select count(*), coalesce(sum(amount), 0) into v_n, v_sum from bill_lines where bill_id = d.id;
  if v_n = 0 or d.total <= 0 then raise exception 'document_empty'; end if;
  if v_sum <> d.subtotal or d.total <> d.subtotal + d.ppn then raise exception 'document_inconsistent'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
  if s.ap_account_id is null or (d.ppn > 0 and s.ppn_input_account_id is null) then
    raise exception 'account_mapping_missing';
  end if;

  v_lines := jsonb_build_array(jsonb_build_object('account_id', s.ap_account_id, 'debit', 0, 'credit', d.total))
    || coalesce((select jsonb_agg(jsonb_build_object('account_id', account_id, 'debit', amount, 'credit', 0, 'memo', description) order by line_no)
                 from bill_lines where bill_id = d.id and amount > 0), '[]'::jsonb);
  if d.ppn > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', s.ppn_input_account_id, 'debit', d.ppn, 'credit', 0, 'memo', 'PPN Masukan'));
  end if;

  v_number := next_number(d.tenant_id, 'BILL', extract(year from d.date)::int);
  v_entry := create_posted_journal(d.tenant_id, d.date, 'Bill ' || v_number, 'BILL', d.id, v_lines, p_user);
  update bills set status = 'POSTED', number = v_number, journal_entry_id = v_entry,
         created_by = coalesce(created_by, p_user) where id = d.id;
end $$;

create function pay_bill(
  p_id uuid, p_date date, p_amount numeric, p_wht_amount numeric, p_cash_account_id uuid, p_user uuid,
  p_tenant uuid default null
) returns uuid language plpgsql as $$
declare
  d bills; s finance_settings; v_type text; v_active boolean; v_wht_acc uuid; v_lines jsonb; v_entry uuid;
  v_pay uuid; v_paid numeric; v_settled numeric;
begin
  select * into d from bills where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status not in ('POSTED', 'PARTIAL') then raise exception 'not_payable'; end if;
  if p_amount is null or p_wht_amount is null or p_date is null or p_amount < 0 or p_wht_amount < 0
     or p_amount + p_wht_amount <= 0 then raise exception 'invalid_amount'; end if;
  if p_wht_amount > 0 and d.wht_type = 'NONE' then raise exception 'wht_not_allowed'; end if;
  if d.wht_settled + p_wht_amount > d.wht_amount then raise exception 'wht_exceeds_document'; end if;
  if p_amount + p_wht_amount > d.total - d.paid_amount - d.wht_settled then
    raise exception 'payment_exceeds_outstanding';
  end if;

  select type, is_active into v_type, v_active from accounts where id = p_cash_account_id and tenant_id = d.tenant_id;
  if v_type is null then raise exception 'account_not_found'; end if;
  if not v_active then raise exception 'account_inactive'; end if;
  if v_type <> 'ASSET' then raise exception 'invalid_cash_account'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
  if p_cash_account_id in (s.ar_account_id, s.ap_account_id, s.ppn_output_account_id, s.ppn_input_account_id,
       s.pph23_prepaid_account_id, s.pph23_payable_account_id, s.pph42_prepaid_account_id, s.pph42_payable_account_id,
       s.retained_earnings_account_id) then
    raise exception 'invalid_cash_account';
  end if;
  v_wht_acc := case d.wht_type when 'PPH23' then s.pph23_payable_account_id when 'PPH4_2' then s.pph42_payable_account_id end;
  if s.ap_account_id is null or (p_wht_amount > 0 and v_wht_acc is null) then raise exception 'account_mapping_missing'; end if;

  v_lines := jsonb_build_array(jsonb_build_object('account_id', s.ap_account_id, 'debit', p_amount + p_wht_amount, 'credit', 0, 'memo', d.number));
  if p_amount > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', p_cash_account_id, 'debit', 0, 'credit', p_amount, 'memo', d.number));
  end if;
  if p_wht_amount > 0 then
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account_id', v_wht_acc, 'debit', 0, 'credit', p_wht_amount, 'memo', 'Potongan ' || d.number));
  end if;
  v_entry := create_posted_journal(d.tenant_id, p_date, 'Payment ' || d.number, 'BILL_PAYMENT', d.id, v_lines, p_user);

  insert into payments (tenant_id, document_type, document_id, date, amount, wht_amount, wht_base, cash_account_id, journal_entry_id, created_by)
  values (d.tenant_id, 'BILL', d.id, p_date, p_amount, p_wht_amount,
    case when p_wht_amount = 0 then 0
         when d.wht_settled + p_wht_amount = d.wht_amount then greatest(d.subtotal - coalesce((select sum(wht_base) from payments
           where document_type = 'BILL' and document_id = d.id and status = 'ACTIVE'), 0), 0)
         else round(d.subtotal * p_wht_amount / d.wht_amount, 2) end,
    p_cash_account_id, v_entry, p_user)
  returning id into v_pay;

  v_paid := d.paid_amount + p_amount;
  v_settled := d.wht_settled + p_wht_amount;
  update bills set paid_amount = v_paid, wht_settled = v_settled,
         status = case when v_paid + v_settled >= d.total then 'PAID' else 'PARTIAL' end
   where id = d.id;
  return v_pay;
end $$;

create function void_bill(p_id uuid, p_date date, p_user uuid, p_tenant uuid default null) returns void
language plpgsql as $$
declare d bills;
begin
  select * into d from bills where id = p_id for update;
  if not found or (p_tenant is not null and d.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  if d.status in ('PARTIAL', 'PAID')
     or exists (select 1 from payments where document_type = 'BILL' and document_id = d.id and status = 'ACTIVE') then
    raise exception 'has_payments';
  end if;
  if d.status <> 'POSTED' then raise exception 'not_posted'; end if;
  perform reverse_journal(d.journal_entry_id, p_date, p_user);
  update bills set status = 'VOID' where id = d.id;
end $$;

-- ---------------------------------------------------------------- void payment
-- Reverses the payment's journal on p_date, takes its amounts off the document and recomputes the
-- status. The payment row stays (status VOID) so the history and the recaps can see it.

create function void_payment(p_payment_id uuid, p_date date, p_user uuid, p_tenant uuid default null) returns void
language plpgsql as $$
declare
  p payments; v_total numeric; v_paid numeric; v_settled numeric; v_rev uuid; v_status text;
begin
  select * into p from payments where id = p_payment_id;
  if not found or (p_tenant is not null and p.tenant_id <> p_tenant) then raise exception 'not_found'; end if;
  -- lock the document first, like pay_*, then re-read the payment under the lock
  if p.document_type = 'INVOICE' then perform 1 from invoices where id = p.document_id for update;
  else perform 1 from bills where id = p.document_id for update; end if;
  select * into p from payments where id = p_payment_id for update;
  if p.status <> 'ACTIVE' then raise exception 'payment_voided'; end if;

  v_rev := reverse_journal(p.journal_entry_id, p_date, p_user);

  if p.document_type = 'INVOICE' then
    select total, paid_amount - p.amount, wht_settled - p.wht_amount into v_total, v_paid, v_settled
      from invoices where id = p.document_id;
  else
    select total, paid_amount - p.amount, wht_settled - p.wht_amount into v_total, v_paid, v_settled
      from bills where id = p.document_id;
  end if;
  v_status := case when v_paid + v_settled <= 0 then 'POSTED' when v_paid + v_settled >= v_total then 'PAID' else 'PARTIAL' end;

  if p.document_type = 'INVOICE' then
    update invoices set paid_amount = v_paid, wht_settled = v_settled, status = v_status where id = p.document_id;
  else
    update bills set paid_amount = v_paid, wht_settled = v_settled, status = v_status where id = p.document_id;
  end if;
  update payments set status = 'VOID', voided_at = now(), reversal_entry_id = v_rev where id = p.id;
end $$;

-- ---------------------------------------------------------------- privileges
-- These functions are for the service role only (the Edge Function). PostgREST exposes functions to
-- anon/authenticated by default, so take that away; the role loop is skipped where the roles do not exist (PGlite).

revoke execute on function
  save_document(text, uuid, uuid, jsonb, jsonb, uuid),
  post_invoice(uuid, uuid, uuid), pay_invoice(uuid, date, numeric, numeric, uuid, uuid, uuid), void_invoice(uuid, date, uuid, uuid),
  post_bill(uuid, uuid, uuid), pay_bill(uuid, date, numeric, numeric, uuid, uuid, uuid), void_bill(uuid, date, uuid, uuid),
  void_payment(uuid, date, uuid, uuid)
from public;

do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format(
        'revoke execute on function save_document(text, uuid, uuid, jsonb, jsonb, uuid),
           post_invoice(uuid, uuid, uuid), pay_invoice(uuid, date, numeric, numeric, uuid, uuid, uuid), void_invoice(uuid, date, uuid, uuid),
           post_bill(uuid, uuid, uuid), pay_bill(uuid, date, numeric, numeric, uuid, uuid, uuid), void_bill(uuid, date, uuid, uuid),
           void_payment(uuid, date, uuid, uuid) from %I', r);
    end if;
  end loop;
end $$;
