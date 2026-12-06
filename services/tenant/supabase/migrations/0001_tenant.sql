-- Tenant service: companies, who belongs to them, roles and their permissions.
-- Every table has RLS enabled and no policies: only the service key reaches them.
-- Plain Postgres: no auth schema, no extensions.

create table tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  legal_name  text,
  npwp        text,
  address     text,
  is_pkp      boolean not null default false,
  created_by  uuid not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table roles (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  name        text not null,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index roles_tenant_name on roles (tenant_id, lower(name));

create table role_permissions (
  role_id     uuid not null references roles(id) on delete cascade,
  permission  text not null,
  primary key (role_id, permission)
);

create table memberships (
  tenant_id   uuid not null references tenants(id) on delete cascade,
  user_id     uuid not null,
  email       text not null,
  role_id     uuid not null references roles(id) on delete restrict,
  created_at  timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index memberships_user on memberships (user_id);
create index memberships_role on memberships (role_id);

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references tenants(id) on delete cascade,
  email       text not null check (email = lower(email)),
  role_id     uuid not null references roles(id) on delete cascade,
  invited_by  uuid,
  status      text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED')),
  created_at  timestamptz not null default now()
);
create unique index invitations_one_pending on invitations (tenant_id, email) where status = 'PENDING';
create index invitations_email on invitations (email);

alter table tenants          enable row level security;
alter table roles            enable row level security;
alter table role_permissions enable row level security;
alter table memberships      enable row level security;
alter table invitations      enable row level security;

-- A tenant always keeps at least one Owner (the system role).
create function guard_last_owner() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from roles where id = old.role_id and is_system) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role_id = old.role_id and new.tenant_id = old.tenant_id then
    return new;
  end if;
  -- The tenant itself is being deleted: nothing left to protect.
  if not exists (select 1 from tenants where id = old.tenant_id) then
    return coalesce(new, old);
  end if;
  -- Serialise membership changes per tenant so two concurrent demotions cannot both pass the check.
  perform 1 from tenants where id = old.tenant_id for update;
  if not exists (
    select 1 from memberships m join roles r on r.id = m.role_id
    where m.tenant_id = old.tenant_id and r.is_system and m.user_id <> old.user_id
  ) then
    raise exception 'last_owner';
  end if;
  return coalesce(new, old);
end $$;

create trigger memberships_last_owner
  before update or delete on memberships
  for each row execute function guard_last_owner();

-- One tenant with its 4 roles and the creator as Owner, atomically.
create function create_tenant(
  p_name text, p_legal_name text, p_npwp text, p_address text, p_is_pkp boolean,
  p_user_id uuid, p_email text
) returns uuid language plpgsql as $$
declare
  v_tenant uuid;
  v_role uuid;
  v_all text[] := array[
    'tenant.settings.manage', 'tenant.members.read', 'tenant.members.manage', 'tenant.roles.manage',
    'finance.accounts.read', 'finance.accounts.manage', 'finance.periods.manage',
    'finance.journals.read', 'finance.journals.manage',
    'finance.contacts.read', 'finance.contacts.manage',
    'finance.invoices.read', 'finance.invoices.manage',
    'finance.bills.read', 'finance.bills.manage',
    'finance.payments.manage', 'finance.tax.read', 'finance.reports.read'
  ];
  v_owner uuid;
begin
  insert into tenants (name, legal_name, npwp, address, is_pkp, created_by)
  values (p_name, p_legal_name, p_npwp, p_address, coalesce(p_is_pkp, false), p_user_id)
  returning id into v_tenant;

  insert into roles (tenant_id, name, is_system) values (v_tenant, 'Owner', true) returning id into v_owner;
  insert into role_permissions select v_owner, unnest(v_all);

  insert into roles (tenant_id, name) values (v_tenant, 'Admin') returning id into v_role;
  insert into role_permissions select v_role, unnest(v_all);

  insert into roles (tenant_id, name) values (v_tenant, 'Accountant') returning id into v_role;
  insert into role_permissions select v_role, p from unnest(v_all) p
    where p like 'finance.%' or p = 'tenant.members.read';

  insert into roles (tenant_id, name) values (v_tenant, 'Viewer') returning id into v_role;
  insert into role_permissions select v_role, p from unnest(v_all) p where p like '%.read';

  insert into memberships (tenant_id, user_id, email, role_id)
  values (v_tenant, p_user_id, lower(p_email), v_owner);
  return v_tenant;
end $$;

-- Raises not_found, email_mismatch or not_pending.
create function accept_invitation(p_invitation_id uuid, p_user_id uuid, p_email text)
returns uuid language plpgsql as $$
declare v invitations;
begin
  select * into v from invitations where id = p_invitation_id for update;
  if not found then raise exception 'not_found'; end if;
  if v.email <> lower(p_email) then raise exception 'email_mismatch'; end if;
  if v.status <> 'PENDING' then raise exception 'not_pending'; end if;
  insert into memberships (tenant_id, user_id, email, role_id)
  values (v.tenant_id, p_user_id, v.email, v.role_id)
  on conflict (tenant_id, user_id) do nothing;
  update invitations set status = 'ACCEPTED' where id = v.id;
  return v.tenant_id;
end $$;

-- Role with its permissions in one step (a duplicate name raises unique_violation).
create function create_role(p_tenant_id uuid, p_name text, p_permissions text[])
returns uuid language plpgsql as $$
declare v_role uuid;
begin
  insert into roles (tenant_id, name) values (p_tenant_id, p_name) returning id into v_role;
  insert into role_permissions select distinct v_role, p from unnest(p_permissions) p;
  return v_role;
end $$;

-- A null name or null permissions keeps the current value.
create function update_role(p_role_id uuid, p_name text, p_permissions text[])
returns void language plpgsql as $$
begin
  if p_name is not null then update roles set name = p_name where id = p_role_id; end if;
  if p_permissions is not null then
    delete from role_permissions where role_id = p_role_id;
    insert into role_permissions select distinct p_role_id, p from unnest(p_permissions) p;
  end if;
end $$;

-- The SQL functions are for the service key only. anon/authenticated exist on Supabase, not everywhere.
do $$
declare r text;
begin
  revoke execute on all functions in schema public from public;
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke execute on all functions in schema public from %I', r);
    end if;
  end loop;
end $$;
