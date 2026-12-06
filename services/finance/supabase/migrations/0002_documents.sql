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
  cash_account_id uuid not null references accounts (id),
  journal_entry_id uuid references journal_entries (id),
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
  if p_amount + p_wht_amount > d.total - d.paid_amount - d.wht_settled then
    raise exception 'payment_exceeds_outstanding';
  end if;

  select type, is_active into v_type, v_active from accounts where id = p_cash_account_id and tenant_id = d.tenant_id;
  if v_type is null then raise exception 'account_not_found'; end if;
  if v_type <> 'ASSET' then raise exception 'invalid_cash_account'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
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

  insert into payments (tenant_id, document_type, document_id, date, amount, wht_amount, cash_account_id, journal_entry_id, created_by)
  values (d.tenant_id, 'INVOICE', d.id, p_date, p_amount, p_wht_amount, p_cash_account_id, v_entry, p_user)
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
     or exists (select 1 from payments where document_type = 'INVOICE' and document_id = d.id) then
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
  if p_amount + p_wht_amount > d.total - d.paid_amount - d.wht_settled then
    raise exception 'payment_exceeds_outstanding';
  end if;

  select type, is_active into v_type, v_active from accounts where id = p_cash_account_id and tenant_id = d.tenant_id;
  if v_type is null then raise exception 'account_not_found'; end if;
  if v_type <> 'ASSET' then raise exception 'invalid_cash_account'; end if;

  select * into s from finance_settings where tenant_id = d.tenant_id;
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

  insert into payments (tenant_id, document_type, document_id, date, amount, wht_amount, cash_account_id, journal_entry_id, created_by)
  values (d.tenant_id, 'BILL', d.id, p_date, p_amount, p_wht_amount, p_cash_account_id, v_entry, p_user)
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
     or exists (select 1 from payments where document_type = 'BILL' and document_id = d.id) then
    raise exception 'has_payments';
  end if;
  if d.status <> 'POSTED' then raise exception 'not_posted'; end if;
  perform reverse_journal(d.journal_entry_id, p_date, p_user);
  update bills set status = 'VOID' where id = d.id;
end $$;
