-- EngageCore Phase 1 — foundation schema
-- Tenancy (organisations), identity (profiles), membership + roles, platform admins, audit log.
-- Every organisation-owned table carries organisation_id and is protected by RLS (PRD §17.4).
-- Client roles get read access through RLS; writes that change tenancy or roles go through
-- SECURITY DEFINER functions so they can be validated and audited on the server.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'admin', 'marketing_manager', 'reviewer', 'employee');
create type public.org_status as enum ('active', 'suspended');
create type public.member_status as enum ('active', 'inactive');
create type public.company_size as enum ('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+');

-- Helper functions live in a schema that the Data API does not expose.
create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_email text not null check (position('@' in business_email) > 1),
  contact_person text not null check (char_length(contact_person) between 2 and 120),
  industry text check (industry is null or char_length(industry) <= 80),
  company_size public.company_size,
  status public.org_status not null default 'active',
  time_zone text not null default 'Africa/Lagos',
  reward_currency char(3) not null default 'NGN',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organisation_members (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null,
  status public.member_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, user_id)
);
create index organisation_members_user_id_idx on public.organisation_members (user_id);

-- EngageCore platform operators. Granted manually (see README); never via the app.
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organisation_id uuid references public.organisations (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organisation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger organisations_touch before update on public.organisations
  for each row execute function private.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger organisation_members_touch before update on public.organisation_members
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Authorisation helpers (SECURITY DEFINER so RLS policies don't recurse)
-- ---------------------------------------------------------------------------
create function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = (select auth.uid()));
$$;

create function private.has_org_role(org_id uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members m
    join public.organisations o on o.id = m.organisation_id
    where m.organisation_id = org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and o.status = 'active'
      and m.role = any (roles)
  );
$$;

create function private.is_org_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_org_role(org_id, enum_range(null::public.org_role));
$$;

-- True when the current user and target_user are both active members of a common organisation.
create function private.shares_org_with(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organisation_members mine
    join public.organisation_members theirs on theirs.organisation_id = mine.organisation_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and theirs.user_id = target_user
  );
$$;

revoke all on all functions in schema private from public;
grant execute on function private.is_super_admin() to authenticated;
grant execute on function private.has_org_role(uuid, public.org_role[]) to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.shares_org_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.organisation_members enable row level security;
alter table public.platform_admins enable row level security;
alter table public.audit_logs enable row level security;

-- Anonymous visitors never read tenant data.
revoke all on public.organisations, public.profiles, public.organisation_members,
  public.platform_admins, public.audit_logs from anon;

-- organisations: members read their own workspace; super admins see the directory.
-- Membership (of any status) is enough to read the workspace row, so a suspended organisation
-- or deactivated member can be shown why access is blocked.
create policy "members read their organisation" on public.organisations
  for select to authenticated
  using (
    exists (
      select 1 from public.organisation_members m
      where m.organisation_id = organisations.id and m.user_id = (select auth.uid())
    )
    or private.is_super_admin()
  );

create policy "owners and admins update their organisation" on public.organisations
  for update to authenticated
  using (private.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (private.has_org_role(id, array['owner', 'admin']::public.org_role[]));

-- Only settings columns are client-editable; status/slug/ownership are server-controlled.
revoke insert, update, delete on public.organisations from authenticated;
grant update (name, business_email, contact_person, industry, company_size, time_zone, reward_currency)
  on public.organisations to authenticated;

-- profiles: read yourself and colleagues; edit only your own name/avatar.
create policy "read own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "read colleague profiles" on public.profiles
  for select to authenticated
  using (private.shares_org_with(id));

create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- organisation_members: visible to members of the same organisation. Writes arrive in Phase 2
-- through validated server functions (invitations, role changes), so none are granted here.
create policy "members read their organisation roster" on public.organisation_members
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_org_member(organisation_id));

revoke insert, update, delete on public.organisation_members from authenticated;

-- platform_admins: a user can only learn whether they themselves are one.
create policy "read own platform admin row" on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete on public.platform_admins from authenticated;

-- audit_logs: organisation owners/admins read their organisation's trail. Inserts are server-side only.
create policy "owners and admins read organisation audit log" on public.audit_logs
  for select to authenticated
  using (
    organisation_id is not null
    and private.has_org_role(organisation_id, array['owner', 'admin']::public.org_role[])
  );

revoke insert, update, delete on public.audit_logs from authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up: create the profile, and for organisation registrations the workspace + owner.
-- Runs inside the auth.users insert, so registration is atomic.
-- ---------------------------------------------------------------------------
create function private.slugify(input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(trim(both '-' from regexp_replace(lower(input), '[^a-z0-9]+', '-', 'g')), ''),
    'organisation'
  );
$$;

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_full_name text := left(trim(coalesce(meta ->> 'full_name', '')), 120);
  v_org_name text;
  v_org_id uuid;
  v_size public.company_size;
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, v_full_name, coalesce(new.email, ''));

  if meta ->> 'signup_type' = 'organisation' then
    v_org_name := left(trim(coalesce(meta ->> 'organisation_name', '')), 120);
    if char_length(v_org_name) < 2 then
      raise exception 'Organisation name is required' using errcode = '22023';
    end if;

    if meta ->> 'company_size' = any (enum_range(null::public.company_size)::text[]) then
      v_size := (meta ->> 'company_size')::public.company_size;
    end if;

    insert into public.organisations (
      name, slug, business_email, contact_person, industry, company_size, created_by
    )
    values (
      v_org_name,
      left(private.slugify(v_org_name), 48) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6),
      coalesce(new.email, ''),
      coalesce(nullif(v_full_name, ''), v_org_name),
      nullif(left(trim(coalesce(meta ->> 'industry', '')), 80), ''),
      v_size,
      new.id
    )
    returning id into v_org_id;

    insert into public.organisation_members (organisation_id, user_id, role)
    values (v_org_id, new.id, 'owner');

    insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id)
    values (v_org_id, new.id, 'organisation.registered', 'organisation', v_org_id::text);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Keep profile email in sync when a user changes it through Supabase Auth.
create function private.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();
