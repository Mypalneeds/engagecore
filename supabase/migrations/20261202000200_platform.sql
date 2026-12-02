-- EngageCore Phases 2–7: team, social identities, campaigns, participation, AI verification,
-- points, leaderboards, rewards, notifications, analytics and platform administration.
--
-- Pattern: reads go through RLS; anything that changes roles, points, statuses or crosses users
-- goes through SECURITY DEFINER functions that check the caller's role and validate input.
-- Clients never write points, verification results or submission statuses directly (PRD §18).

-- ===========================================================================
-- Types
-- ===========================================================================
create type public.social_platform as enum ('instagram', 'facebook', 'tiktok', 'linkedin');
create type public.engagement_activity as enum ('like', 'comment', 'share', 'repost', 'follow', 'save', 'special');
create type public.identity_status as enum ('pending', 'verified', 'rejected');
create type public.invitation_status as enum ('pending', 'accepted', 'revoked');
create type public.campaign_status as enum ('draft', 'active', 'paused', 'completed', 'cancelled');
create type public.campaign_type as enum ('monthly', 'weekly', 'department', 'special', 'anniversary', 'product_launch');
create type public.submission_status as enum (
  'processing', 'ai_matched', 'pending_review', 'approved', 'rejected', 'resubmission_required'
);
create type public.points_kind as enum ('award', 'adjustment', 'reversal');
create type public.reward_type as enum ('cash', 'gift_voucher', 'shopping_voucher', 'merchandise', 'recognition', 'department_award');
create type public.winner_status as enum ('announced', 'paid');

-- ===========================================================================
-- Organisation settings used by later phases
-- ===========================================================================
alter table public.organisations
  add column auto_approve_ai_matched boolean not null default false,
  add column ai_match_threshold int not null default 90 check (ai_match_threshold between 50 and 100),
  add column ai_review_threshold int not null default 70 check (ai_review_threshold between 0 and 100),
  add column default_points jsonb not null default
    '{"like":5,"comment":15,"share":20,"repost":20,"follow":10,"save":5,"special":25}'::jsonb;

grant update (auto_approve_ai_matched, ai_match_threshold, ai_review_threshold, default_points)
  on public.organisations to authenticated;

-- ===========================================================================
-- Departments and employee details (PRD §7)
-- ===========================================================================
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index departments_org_name_key on public.departments (organisation_id, lower(name));

alter table public.organisation_members
  add column department_id uuid references public.departments (id) on delete set null,
  add column employee_code text check (employee_code is null or char_length(employee_code) <= 40),
  add column job_title text check (job_title is null or char_length(job_title) <= 80);
create unique index organisation_members_employee_code_key
  on public.organisation_members (organisation_id, lower(employee_code)) where employee_code is not null;

-- ===========================================================================
-- Invitations: shareable links, no paid email service needed
-- ===========================================================================
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  email text check (email is null or position('@' in email) > 1),
  full_name text check (full_name is null or char_length(full_name) <= 120),
  role public.org_role not null default 'employee',
  department_id uuid references public.departments (id) on delete set null,
  employee_code text,
  job_title text,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null default now() + interval '30 days',
  created_by uuid references auth.users (id) on delete set null,
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_org_idx on public.invitations (organisation_id, created_at desc);

-- ===========================================================================
-- Social identities (PRD §7.3): history preserved, unique per organisation
-- ===========================================================================
create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform public.social_platform not null,
  username text not null check (char_length(username) between 1 and 100),
  normalized_username text not null,
  status public.identity_status not null default 'pending',
  verification_code text not null default 'EC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
  is_current boolean not null default true,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  replaced_at timestamptz
);
-- One current identity per employee per platform …
create unique index social_accounts_current_per_user
  on public.social_accounts (organisation_id, user_id, platform) where is_current;
-- … and a username can only belong to one employee in an organisation.
create unique index social_accounts_unique_identity
  on public.social_accounts (organisation_id, platform, normalized_username) where is_current and status <> 'rejected';

-- ===========================================================================
-- Campaigns, posts and challenges (PRD §8)
-- ===========================================================================
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 140),
  description text check (description is null or char_length(description) <= 4000),
  rules text check (rules is null or char_length(rules) <= 4000),
  campaign_type public.campaign_type not null default 'special',
  status public.campaign_status not null default 'draft',
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '30 days',
  department_ids uuid[] not null default '{}', -- empty = everyone in the organisation
  created_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index campaigns_org_idx on public.campaigns (organisation_id, status, starts_at desc);
create trigger campaigns_touch before update on public.campaigns
  for each row execute function private.touch_updated_at();

create table public.campaign_posts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  platform public.social_platform not null,
  url text not null check (url ~* '^https://'),
  title text check (title is null or char_length(title) <= 140),
  published_on date,
  created_at timestamptz not null default now()
);
create index campaign_posts_campaign_idx on public.campaign_posts (campaign_id);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  post_id uuid not null references public.campaign_posts (id) on delete cascade,
  activity public.engagement_activity not null,
  points int not null check (points between 0 and 1000),
  instructions text check (instructions is null or char_length(instructions) <= 1000),
  max_submissions int not null default 1 check (max_submissions between 1 and 20),
  deadline timestamptz,
  created_at timestamptz not null default now()
);
create index challenges_campaign_idx on public.challenges (campaign_id);

-- ===========================================================================
-- Submissions and AI verification (PRD §9–10)
-- ===========================================================================
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform public.social_platform not null,
  activity public.engagement_activity not null,
  screenshot_path text not null,
  image_hash text not null check (image_hash ~ '^[a-f0-9]{64}$'),
  note text check (note is null or char_length(note) <= 500),
  status public.submission_status not null default 'processing',
  duplicate_of uuid references public.submissions (id) on delete set null,
  ai_attempts int not null default 0,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  points_awarded int not null default 0,
  submitted_at timestamptz not null default now()
);
create index submissions_org_status_idx on public.submissions (organisation_id, status, submitted_at desc);
create index submissions_user_idx on public.submissions (user_id, submitted_at desc);
create index submissions_challenge_user_idx on public.submissions (challenge_id, user_id);
create index submissions_hash_idx on public.submissions (organisation_id, image_hash);

create table public.ai_verifications (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  model text,
  succeeded boolean not null,
  error text,
  detected_platform text,
  detected_username text,
  detected_activity text,
  action_completed boolean,
  confidence int,
  post_context text,
  inconsistencies text[],
  platform_match boolean,
  username_match boolean,
  activity_match boolean,
  decision public.submission_status,
  decision_reasons text[],
  latency_ms int,
  raw jsonb,
  created_at timestamptz not null default now()
);
create index ai_verifications_submission_idx on public.ai_verifications (submission_id, created_at desc);
create index ai_verifications_created_idx on public.ai_verifications (created_at);

-- ===========================================================================
-- Points ledger (PRD §11): append-only; leaderboards are computed from it
-- ===========================================================================
create table public.points_transactions (
  id bigint generated always as identity primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  challenge_id uuid references public.challenges (id) on delete set null,
  submission_id uuid references public.submissions (id) on delete set null,
  kind public.points_kind not null,
  points int not null,
  reason text,
  authorised_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index points_one_award_per_submission
  on public.points_transactions (submission_id) where kind = 'award';
create index points_org_user_idx on public.points_transactions (organisation_id, user_id, created_at);

create function private.forbid_ledger_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'points transactions are append-only' using errcode = '42501';
end;
$$;
create trigger points_transactions_append_only before update or delete on public.points_transactions
  for each row when (current_user not in ('postgres', 'supabase_admin'))
  execute function private.forbid_ledger_changes();

-- ===========================================================================
-- Rewards (PRD §13)
-- ===========================================================================
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  reward_type public.reward_type not null default 'cash',
  value numeric(14, 2) check (value is null or value >= 0),
  currency char(3) not null default 'NGN',
  position int not null check (position between 1 and 100),
  eligibility text check (eligibility is null or char_length(eligibility) <= 500),
  created_at timestamptz not null default now()
);
create unique index rewards_campaign_position_key on public.rewards (campaign_id, position);

create table public.reward_winners (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  reward_id uuid not null references public.rewards (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  position int not null,
  points int not null,
  status public.winner_status not null default 'announced',
  announced_by uuid references auth.users (id) on delete set null,
  announced_at timestamptz not null default now(),
  paid_at date,
  payment_note text check (payment_note is null or char_length(payment_note) <= 500),
  confirmed_by uuid references auth.users (id) on delete set null,
  unique (reward_id)
);

-- ===========================================================================
-- Notifications (PRD §16), in-app only
-- ===========================================================================
create table public.notifications (
  id bigint generated always as identity primary key,
  organisation_id uuid references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ===========================================================================
-- Internal helpers
-- ===========================================================================
create function private.normalize_username(p_platform public.social_platform, p_username text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_platform = 'facebook' then lower(regexp_replace(trim(p_username), '\s+', ' ', 'g'))
    else lower(regexp_replace(trim(p_username), '^@+', ''))
  end;
$$;

create function private.notify(p_org uuid, p_user uuid, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (organisation_id, user_id, title, body, link)
  values (p_org, p_user, p_title, p_body, p_link);
$$;

create function private.notify_roles(p_org uuid, p_roles public.org_role[], p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (organisation_id, user_id, title, body, link)
  select p_org, m.user_id, p_title, p_body, p_link
  from public.organisation_members m
  where m.organisation_id = p_org and m.status = 'active' and m.role = any (p_roles);
$$;

create function private.audit(p_org uuid, p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id, metadata)
  values (p_org, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

-- Raises unless the caller holds one of the roles in an active organisation.
create function private.require_role(p_org uuid, p_roles public.org_role[])
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.has_org_role(p_org, p_roles) then
    raise exception 'You do not have permission to do this' using errcode = '42501';
  end if;
end;
$$;

create function private.can_see_campaign(p_campaign uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.campaigns c
    join public.organisation_members m on m.organisation_id = c.organisation_id
    join public.organisations o on o.id = c.organisation_id
    where c.id = p_campaign
      and m.user_id = auth.uid() and m.status = 'active' and o.status = 'active'
      and (
        m.role in ('owner', 'admin', 'marketing_manager', 'reviewer')
        or (
          c.status in ('active', 'paused', 'completed')
          and (cardinality(c.department_ids) = 0 or m.department_id = any (c.department_ids))
        )
      )
  );
$$;

grant execute on function private.can_see_campaign(uuid) to authenticated;

-- Workspace roles that manage or review (shorthand arrays)
create function private.managers() returns public.org_role[] language sql immutable as $$
  select array['owner', 'admin']::public.org_role[];
$$;
create function private.campaigners() returns public.org_role[] language sql immutable as $$
  select array['owner', 'admin', 'marketing_manager']::public.org_role[];
$$;
create function private.reviewers() returns public.org_role[] language sql immutable as $$
  select array['owner', 'admin', 'marketing_manager', 'reviewer']::public.org_role[];
$$;
grant execute on function private.managers(), private.campaigners(), private.reviewers() to authenticated;

-- ===========================================================================
-- Row Level Security
-- ===========================================================================
alter table public.departments enable row level security;
alter table public.invitations enable row level security;
alter table public.social_accounts enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_posts enable row level security;
alter table public.challenges enable row level security;
alter table public.submissions enable row level security;
alter table public.ai_verifications enable row level security;
alter table public.points_transactions enable row level security;
alter table public.rewards enable row level security;
alter table public.reward_winners enable row level security;
alter table public.notifications enable row level security;

revoke all on public.departments, public.invitations, public.social_accounts, public.campaigns,
  public.campaign_posts, public.challenges, public.submissions, public.ai_verifications,
  public.points_transactions, public.rewards, public.reward_winners, public.notifications from anon;

-- departments: members read; owners/admins manage directly.
create policy "members read departments" on public.departments for select to authenticated
  using (private.is_org_member(organisation_id));
create policy "managers insert departments" on public.departments for insert to authenticated
  with check (private.has_org_role(organisation_id, private.managers()));
create policy "managers update departments" on public.departments for update to authenticated
  using (private.has_org_role(organisation_id, private.managers()))
  with check (private.has_org_role(organisation_id, private.managers()));
create policy "managers delete departments" on public.departments for delete to authenticated
  using (private.has_org_role(organisation_id, private.managers()));

-- invitations: managers read; writes via functions.
create policy "managers read invitations" on public.invitations for select to authenticated
  using (private.has_org_role(organisation_id, private.managers()));
revoke insert, update, delete on public.invitations from authenticated;

-- social accounts: own rows, or reviewers of the organisation. Writes via functions.
create policy "read own or review social accounts" on public.social_accounts for select to authenticated
  using (user_id = auth.uid() or private.has_org_role(organisation_id, private.reviewers()));
revoke insert, update, delete on public.social_accounts from authenticated;

-- campaigns / posts / challenges: visibility via can_see_campaign; campaign managers write.
create policy "read visible campaigns" on public.campaigns for select to authenticated
  using (private.can_see_campaign(id));
create policy "campaigners insert campaigns" on public.campaigns for insert to authenticated
  with check (private.has_org_role(organisation_id, private.campaigners()) and status = 'draft');
create policy "campaigners update campaigns" on public.campaigns for update to authenticated
  using (private.has_org_role(organisation_id, private.campaigners()) and status not in ('completed', 'cancelled'))
  with check (private.has_org_role(organisation_id, private.campaigners()));
create policy "campaigners delete draft campaigns" on public.campaigns for delete to authenticated
  using (private.has_org_role(organisation_id, private.campaigners()) and status = 'draft');
revoke update on public.campaigns from authenticated;
grant update (title, description, rules, campaign_type, starts_at, ends_at, department_ids) on public.campaigns to authenticated;

create function private.campaign_editable(p_campaign uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.campaigns c
    where c.id = p_campaign and c.status not in ('completed', 'cancelled')
      and private.has_org_role(c.organisation_id, private.campaigners())
  );
$$;
grant execute on function private.campaign_editable(uuid) to authenticated;

create policy "read posts of visible campaigns" on public.campaign_posts for select to authenticated
  using (private.can_see_campaign(campaign_id));
create policy "campaigners write posts" on public.campaign_posts for insert to authenticated
  with check (private.campaign_editable(campaign_id)
    and organisation_id = (select organisation_id from public.campaigns where id = campaign_id));
create policy "campaigners update posts" on public.campaign_posts for update to authenticated
  using (private.campaign_editable(campaign_id)) with check (private.campaign_editable(campaign_id));
create policy "campaigners delete posts" on public.campaign_posts for delete to authenticated
  using (private.campaign_editable(campaign_id));

create policy "read challenges of visible campaigns" on public.challenges for select to authenticated
  using (private.can_see_campaign(campaign_id));
create policy "campaigners write challenges" on public.challenges for insert to authenticated
  with check (private.campaign_editable(campaign_id)
    and organisation_id = (select organisation_id from public.campaigns where id = campaign_id)
    and exists (select 1 from public.campaign_posts p where p.id = post_id and p.campaign_id = challenges.campaign_id));
create policy "campaigners update challenges" on public.challenges for update to authenticated
  using (private.campaign_editable(campaign_id)) with check (private.campaign_editable(campaign_id));
create policy "campaigners delete challenges" on public.challenges for delete to authenticated
  using (private.campaign_editable(campaign_id));

-- submissions: own rows, or reviewers. Writes via functions only.
create policy "read own or review submissions" on public.submissions for select to authenticated
  using (user_id = auth.uid() or private.has_org_role(organisation_id, private.reviewers()));
revoke insert, update, delete on public.submissions from authenticated;

create policy "read ai results of visible submissions" on public.ai_verifications for select to authenticated
  using (
    private.has_org_role(organisation_id, private.reviewers())
    or exists (select 1 from public.submissions s where s.id = submission_id and s.user_id = auth.uid())
  );
revoke insert, update, delete on public.ai_verifications from authenticated;

create policy "read own or managed points" on public.points_transactions for select to authenticated
  using (user_id = auth.uid() or private.has_org_role(organisation_id, private.managers()));
revoke insert, update, delete on public.points_transactions from authenticated;

create policy "members read rewards" on public.rewards for select to authenticated
  using (private.is_org_member(organisation_id));
create policy "managers write rewards" on public.rewards for insert to authenticated
  with check (private.has_org_role(organisation_id, private.campaigners()));
create policy "managers update rewards" on public.rewards for update to authenticated
  using (private.has_org_role(organisation_id, private.campaigners()))
  with check (private.has_org_role(organisation_id, private.campaigners()));
create policy "managers delete rewards" on public.rewards for delete to authenticated
  using (private.has_org_role(organisation_id, private.campaigners())
    and not exists (select 1 from public.reward_winners w where w.reward_id = rewards.id));

create policy "members read winners" on public.reward_winners for select to authenticated
  using (private.is_org_member(organisation_id));
revoke insert, update, delete on public.reward_winners from authenticated;

create policy "read own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ===========================================================================
-- Evidence storage (PRD §17.5): private bucket, path = <org>/<user>/<random>.<ext>
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "members upload own evidence" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidence'
    and (storage.foldername(name))[2] = auth.uid()::text
    and private.is_org_member(((storage.foldername(name))[1])::uuid)
  );

create policy "read own or reviewable evidence" on storage.objects for select to authenticated
  using (
    bucket_id = 'evidence'
    and (
      (storage.foldername(name))[2] = auth.uid()::text
      or private.has_org_role(((storage.foldername(name))[1])::uuid, private.reviewers())
    )
  );

-- ===========================================================================
-- Phase 2: team management functions
-- ===========================================================================

-- Create one or more invitations. p_invites: [{email, full_name, role, department, employee_code, job_title}]
-- "department" is matched by name and created if missing. Returns the new invitations.
create function public.create_invitations(p_org uuid, p_invites jsonb)
returns setof public.invitations
language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  v_role public.org_role;
  v_dept uuid;
  v_dept_name text;
  v_email text;
  v_inv public.invitations;
  v_count int := 0;
begin
  perform private.require_role(p_org, private.managers());
  if jsonb_typeof(p_invites) <> 'array' or jsonb_array_length(p_invites) = 0 then
    raise exception 'No invitations supplied' using errcode = '22023';
  end if;
  if jsonb_array_length(p_invites) > 500 then
    raise exception 'Import at most 500 people at a time' using errcode = '22023';
  end if;

  for item in select * from jsonb_array_elements(p_invites) loop
    v_role := coalesce(nullif(item ->> 'role', ''), 'employee')::public.org_role;
    if v_role = 'owner' and not private.has_org_role(p_org, array['owner']::public.org_role[]) then
      raise exception 'Only an owner can invite another owner' using errcode = '42501';
    end if;

    v_email := nullif(lower(trim(coalesce(item ->> 'email', ''))), '');
    if v_email is not null and exists (
      select 1 from public.organisation_members m join public.profiles p on p.id = m.user_id
      where m.organisation_id = p_org and lower(p.email) = v_email
    ) then
      continue; -- already a member
    end if;

    v_dept := null;
    v_dept_name := nullif(trim(coalesce(item ->> 'department', '')), '');
    if v_dept_name is not null then
      select id into v_dept from public.departments where organisation_id = p_org and lower(name) = lower(v_dept_name);
      if v_dept is null then
        insert into public.departments (organisation_id, name) values (p_org, left(v_dept_name, 80)) returning id into v_dept;
      end if;
    elsif nullif(item ->> 'department_id', '') is not null then
      select id into v_dept from public.departments
      where organisation_id = p_org and id = (item ->> 'department_id')::uuid;
    end if;

    -- Re-inviting the same email replaces the earlier pending link.
    if v_email is not null then
      update public.invitations set status = 'revoked'
      where organisation_id = p_org and lower(email) = v_email and status = 'pending';
    end if;

    insert into public.invitations (organisation_id, email, full_name, role, department_id, employee_code, job_title, created_by)
    values (
      p_org, v_email,
      nullif(left(trim(coalesce(item ->> 'full_name', '')), 120), ''),
      v_role, v_dept,
      nullif(left(trim(coalesce(item ->> 'employee_code', '')), 40), ''),
      nullif(left(trim(coalesce(item ->> 'job_title', '')), 80), ''),
      auth.uid()
    )
    returning * into v_inv;
    v_count := v_count + 1;
    return next v_inv;
  end loop;

  perform private.audit(p_org, 'invitations.created', 'invitation', null, jsonb_build_object('count', v_count));
end;
$$;

create function public.revoke_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organisation_id into v_org from public.invitations where id = p_invitation;
  perform private.require_role(v_org, private.managers());
  update public.invitations set status = 'revoked' where id = p_invitation and status = 'pending';
  perform private.audit(v_org, 'invitation.revoked', 'invitation', p_invitation::text);
end;
$$;

-- Public lookup so the join page can show who is inviting (no sensitive data).
create function public.get_invitation(p_token text)
returns table (organisation_name text, role public.org_role, email text, full_name text, valid boolean)
language sql stable security definer set search_path = '' as $$
  select o.name, i.role, i.email, i.full_name,
    (i.status = 'pending' and i.expires_at > now() and o.status = 'active')
  from public.invitations i join public.organisations o on o.id = i.organisation_id
  where i.token = p_token;
$$;

create function private.accept_invitation_for(p_token text, p_user uuid, p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_inv public.invitations;
begin
  select * into v_inv from public.invitations where token = p_token for update;
  if v_inv.id is null or v_inv.status <> 'pending' or v_inv.expires_at <= now() then
    raise exception 'This invitation link is no longer valid' using errcode = '22023';
  end if;
  if v_inv.email is not null and lower(v_inv.email) <> lower(coalesce(p_email, '')) then
    raise exception 'This invitation was sent to a different email address' using errcode = '22023';
  end if;

  insert into public.organisation_members (organisation_id, user_id, role, department_id, employee_code, job_title)
  values (v_inv.organisation_id, p_user, v_inv.role, v_inv.department_id, v_inv.employee_code, v_inv.job_title)
  on conflict (organisation_id, user_id) do nothing;

  update public.invitations set status = 'accepted', accepted_by = p_user, accepted_at = now() where id = v_inv.id;

  insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id)
  values (v_inv.organisation_id, p_user, 'invitation.accepted', 'invitation', v_inv.id::text);

  perform private.notify_roles(v_inv.organisation_id, private.managers(), 'New team member joined',
    coalesce(v_inv.full_name, p_email) || ' accepted their invitation.', '/admin/team');
  return v_inv.organisation_id;
end;
$$;

-- For people who already have an EngageCore account.
create function public.accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  return private.accept_invitation_for(p_token, auth.uid(), v_email);
end;
$$;

-- Sign-up trigger: extend Phase 1's handler with invitation sign-ups.
create or replace function private.handle_new_user()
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

    perform private.notify_roles(v_org_id, array['owner']::public.org_role[], 'Welcome to EngageCore',
      'Invite your team from the Team page, then create your first campaign.', '/admin/team');

  elsif meta ->> 'signup_type' = 'invitation' then
    perform private.accept_invitation_for(meta ->> 'invite_token', new.id, new.email);
  end if;

  return new;
end;
$$;

-- Change a member's role, status or details.
create function public.update_member(
  p_member uuid,
  p_role public.org_role default null,
  p_status public.member_status default null,
  p_department uuid default null,
  p_clear_department boolean default false,
  p_employee_code text default null,
  p_job_title text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.organisation_members;
  v_is_owner boolean;
  v_owners int;
begin
  select * into m from public.organisation_members where id = p_member for update;
  if m.id is null then raise exception 'Member not found' using errcode = '22023'; end if;
  perform private.require_role(m.organisation_id, private.managers());
  v_is_owner := private.has_org_role(m.organisation_id, array['owner']::public.org_role[]);

  if (p_role is not null and p_role <> m.role) or (p_status is not null and p_status <> m.status) then
    if m.user_id = auth.uid() then
      raise exception 'You cannot change your own role or status' using errcode = '42501';
    end if;
    if (m.role = 'owner' or p_role = 'owner') and not v_is_owner then
      raise exception 'Only an owner can change owner access' using errcode = '42501';
    end if;
    if m.role = 'owner' and (coalesce(p_role, m.role) <> 'owner' or coalesce(p_status, m.status) <> 'active') then
      select count(*) into v_owners from public.organisation_members
      where organisation_id = m.organisation_id and role = 'owner' and status = 'active';
      if v_owners <= 1 then
        raise exception 'An organisation needs at least one active owner' using errcode = '22023';
      end if;
    end if;
  end if;

  if p_department is not null and not exists (
    select 1 from public.departments where id = p_department and organisation_id = m.organisation_id
  ) then
    raise exception 'Unknown department' using errcode = '22023';
  end if;

  update public.organisation_members set
    role = coalesce(p_role, role),
    status = coalesce(p_status, status),
    department_id = case when p_clear_department then null else coalesce(p_department, department_id) end,
    employee_code = case when p_employee_code is null then employee_code else nullif(left(trim(p_employee_code), 40), '') end,
    job_title = case when p_job_title is null then job_title else nullif(left(trim(p_job_title), 80), '') end
  where id = p_member;

  perform private.audit(m.organisation_id, 'member.updated', 'member', p_member::text,
    jsonb_build_object('from_role', m.role, 'to_role', coalesce(p_role, m.role),
      'from_status', m.status, 'to_status', coalesce(p_status, m.status)));
end;
$$;

-- Team roster with names and emails, for managers (profiles are otherwise private to colleagues).
create function public.get_team(p_org uuid)
returns table (
  member_id uuid, user_id uuid, full_name text, email text, role public.org_role, status public.member_status,
  department_id uuid, department text, employee_code text, job_title text, joined_at timestamptz,
  total_points bigint, identities int
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.reviewers());
  return query
    select m.id, m.user_id, p.full_name, p.email, m.role, m.status, m.department_id, d.name,
      m.employee_code, m.job_title, m.created_at,
      coalesce((select sum(t.points) from public.points_transactions t
        where t.organisation_id = p_org and t.user_id = m.user_id), 0)::bigint,
      (select count(*)::int from public.social_accounts s
        where s.organisation_id = p_org and s.user_id = m.user_id and s.is_current and s.status <> 'rejected')
    from public.organisation_members m
    join public.profiles p on p.id = m.user_id
    left join public.departments d on d.id = m.department_id
    where m.organisation_id = p_org
    order by m.created_at;
end;
$$;

-- ===========================================================================
-- Phase 2: social identities
-- ===========================================================================
create function public.set_social_account(p_org uuid, p_platform public.social_platform, p_username text)
returns public.social_accounts
language plpgsql security definer set search_path = '' as $$
declare
  v_norm text;
  v_current public.social_accounts;
  v_new public.social_accounts;
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_username, ''))) < 1 or char_length(p_username) > 100 then
    raise exception 'Enter a username' using errcode = '22023';
  end if;
  v_norm := private.normalize_username(p_platform, p_username);

  select * into v_current from public.social_accounts
  where organisation_id = p_org and user_id = auth.uid() and platform = p_platform and is_current for update;
  if v_current.id is not null and v_current.normalized_username = v_norm and v_current.status <> 'rejected' then
    return v_current;
  end if;

  if exists (
    select 1 from public.social_accounts
    where organisation_id = p_org and platform = p_platform and normalized_username = v_norm
      and is_current and status <> 'rejected' and user_id <> auth.uid()
  ) then
    raise exception 'That username is already registered to another person in your organisation' using errcode = '23505';
  end if;

  -- Keep history: retire the old identity rather than editing it (re-verification required).
  if v_current.id is not null then
    update public.social_accounts set is_current = false, replaced_at = now() where id = v_current.id;
  end if;

  insert into public.social_accounts (organisation_id, user_id, platform, username, normalized_username)
  values (p_org, auth.uid(), p_platform, trim(p_username), v_norm)
  returning * into v_new;

  perform private.audit(p_org, 'social_account.registered', 'social_account', v_new.id::text,
    jsonb_build_object('platform', p_platform, 'username', v_new.username,
      'previous', v_current.username));
  return v_new;
end;
$$;

create function public.review_social_account(p_account uuid, p_verified boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.social_accounts;
begin
  select * into a from public.social_accounts where id = p_account for update;
  if a.id is null or not a.is_current then raise exception 'Identity not found' using errcode = '22023'; end if;
  perform private.require_role(a.organisation_id, private.reviewers());
  if a.user_id = auth.uid() then
    raise exception 'You cannot verify your own identity' using errcode = '42501';
  end if;
  update public.social_accounts set
    status = case when p_verified then 'verified' else 'rejected' end::public.identity_status,
    verified_by = auth.uid(), verified_at = now()
  where id = p_account;
  perform private.audit(a.organisation_id, case when p_verified then 'social_account.verified' else 'social_account.rejected' end,
    'social_account', p_account::text, jsonb_build_object('platform', a.platform, 'username', a.username));
  perform private.notify(a.organisation_id, a.user_id,
    case when p_verified then 'Social account verified' else 'Social account not verified' end,
    initcap(a.platform::text) || ' @' || a.username ||
      case when p_verified then ' is now verified.' else ' could not be verified. Please check it and register it again.' end,
    '/employee/profile');
end;
$$;

-- ===========================================================================
-- Phase 3: campaign lifecycle
-- ===========================================================================
create function public.set_campaign_status(p_campaign uuid, p_status public.campaign_status)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.campaigns;
begin
  select * into c from public.campaigns where id = p_campaign for update;
  if c.id is null then raise exception 'Campaign not found' using errcode = '22023'; end if;
  perform private.require_role(c.organisation_id, private.campaigners());

  if c.status in ('completed', 'cancelled') then
    raise exception 'This campaign is closed and read-only' using errcode = '22023';
  end if;
  if p_status = 'draft' and c.status <> 'draft' then
    raise exception 'A published campaign cannot return to draft' using errcode = '22023';
  end if;
  if p_status = 'active' and not exists (select 1 from public.challenges where campaign_id = p_campaign) then
    raise exception 'Add at least one challenge before publishing' using errcode = '22023';
  end if;

  update public.campaigns set status = p_status,
    published_at = case when p_status = 'active' and published_at is null then now() else published_at end
  where id = p_campaign;

  perform private.audit(c.organisation_id, 'campaign.' || p_status::text, 'campaign', p_campaign::text,
    jsonb_build_object('from', c.status));

  if p_status = 'active' and c.published_at is null then
    insert into public.notifications (organisation_id, user_id, title, body, link)
    select c.organisation_id, m.user_id, 'New campaign: ' || c.title,
      'Take part in the challenges and earn points.', '/employee/campaigns/' || c.id
    from public.organisation_members m
    where m.organisation_id = c.organisation_id and m.status = 'active'
      and (cardinality(c.department_ids) = 0 or m.department_id = any (c.department_ids));
  end if;
end;
$$;

-- ===========================================================================
-- Phase 4: submissions
-- ===========================================================================
create function public.create_submission(
  p_challenge uuid, p_screenshot_path text, p_image_hash text, p_note text default null
)
returns public.submissions
language plpgsql security definer set search_path = '' as $$
declare
  ch public.challenges;
  c public.campaigns;
  p public.campaign_posts;
  v_member public.organisation_members;
  v_count int;
  v_dup uuid;
  v_sub public.submissions;
begin
  select * into ch from public.challenges where id = p_challenge;
  if ch.id is null then raise exception 'Challenge not found' using errcode = '22023'; end if;
  select * into c from public.campaigns where id = ch.campaign_id;
  select * into p from public.campaign_posts where id = ch.post_id;

  select * into v_member from public.organisation_members
  where organisation_id = ch.organisation_id and user_id = auth.uid() and status = 'active';
  if v_member.id is null or not private.is_org_member(ch.organisation_id) then
    raise exception 'You are not an active member of this organisation' using errcode = '42501';
  end if;
  if cardinality(c.department_ids) > 0 and (v_member.department_id is null or not v_member.department_id = any (c.department_ids)) then
    raise exception 'This campaign is not open to your department' using errcode = '42501';
  end if;
  if c.status <> 'active' then
    raise exception 'This campaign is not accepting submissions' using errcode = '22023';
  end if;
  if now() < c.starts_at or now() > c.ends_at or (ch.deadline is not null and now() > ch.deadline) then
    raise exception 'Submissions are only accepted during the campaign period' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.social_accounts
    where organisation_id = ch.organisation_id and user_id = auth.uid() and platform = p.platform
      and is_current and status <> 'rejected'
  ) then
    raise exception 'Register your % username on your profile before taking part', initcap(p.platform::text)
      using errcode = '22023';
  end if;

  select count(*) into v_count from public.submissions
  where challenge_id = p_challenge and user_id = auth.uid()
    and status not in ('rejected', 'resubmission_required');
  if v_count >= ch.max_submissions then
    raise exception 'You have already submitted evidence for this challenge' using errcode = '23505';
  end if;

  if p_screenshot_path is null
     or split_part(p_screenshot_path, '/', 1) <> ch.organisation_id::text
     or split_part(p_screenshot_path, '/', 2) <> auth.uid()::text then
    raise exception 'Invalid screenshot location' using errcode = '22023';
  end if;
  if p_image_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid screenshot' using errcode = '22023';
  end if;

  select id into v_dup from public.submissions
  where organisation_id = ch.organisation_id and image_hash = p_image_hash
  order by submitted_at limit 1;

  insert into public.submissions (
    organisation_id, campaign_id, challenge_id, user_id, platform, activity,
    screenshot_path, image_hash, note, duplicate_of, status
  )
  values (
    ch.organisation_id, ch.campaign_id, ch.id, auth.uid(), p.platform, ch.activity,
    p_screenshot_path, p_image_hash, nullif(left(trim(coalesce(p_note, '')), 500), ''), v_dup,
    case when v_dup is null then 'processing' else 'pending_review' end::public.submission_status
  )
  returning * into v_sub;

  if v_dup is not null then
    insert into public.ai_verifications (organisation_id, submission_id, succeeded, error, decision, decision_reasons)
    values (ch.organisation_id, v_sub.id, false, 'skipped', 'pending_review',
      array['This exact screenshot was already submitted']);
    perform private.notify_roles(ch.organisation_id, private.reviewers(), 'Duplicate screenshot flagged',
      'A submission reused a screenshot that was already submitted.', '/admin/submissions/' || v_sub.id);
  end if;

  return v_sub;
end;
$$;

-- Award points for an approved submission (idempotent; one award per submission).
create function private.award_points(p_submission uuid, p_authorised_by uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare s public.submissions; ch public.challenges; v_points int;
begin
  select * into s from public.submissions where id = p_submission;
  select * into ch from public.challenges where id = s.challenge_id;
  v_points := coalesce(ch.points, 0);
  insert into public.points_transactions (organisation_id, user_id, campaign_id, challenge_id, submission_id, kind, points, reason, authorised_by)
  values (s.organisation_id, s.user_id, s.campaign_id, s.challenge_id, s.id, 'award', v_points,
    initcap(s.activity::text) || ' on ' || initcap(s.platform::text), p_authorised_by)
  on conflict do nothing;
  update public.submissions set points_awarded = v_points where id = p_submission;
  return v_points;
end;
$$;

-- Called by the server (service role) with the AI's structured output. All decision rules live here,
-- so the AI can never bypass identity, campaign, duplicate or permission checks (PRD §10.6).
create function public.apply_ai_result(
  p_submission uuid,
  p_model text,
  p_succeeded boolean,
  p_result jsonb default null,
  p_error text default null,
  p_latency_ms int default null
)
returns public.submission_status
language plpgsql security definer set search_path = '' as $$
declare
  s public.submissions;
  o public.organisations;
  v_identity text;
  v_detected_user text;
  v_platform_match boolean;
  v_username_match boolean;
  v_activity_match boolean;
  v_completed boolean;
  v_conf int;
  v_reasons text[] := '{}';
  v_decision public.submission_status;
begin
  select * into s from public.submissions where id = p_submission for update;
  if s.id is null then raise exception 'Submission not found' using errcode = '22023'; end if;
  select * into o from public.organisations where id = s.organisation_id;

  update public.submissions set ai_attempts = ai_attempts + 1 where id = s.id;

  -- Only submissions still waiting for AI can be decided here.
  if s.status <> 'processing' then
    return s.status;
  end if;

  if not p_succeeded or p_result is null then
    v_decision := 'pending_review';
    v_reasons := array['AI check unavailable: ' || coalesce(p_error, 'unknown error') || '. Sent to manual review.'];
    insert into public.ai_verifications (organisation_id, submission_id, model, succeeded, error, decision, decision_reasons, latency_ms)
    values (s.organisation_id, s.id, p_model, false, left(p_error, 500), v_decision, v_reasons, p_latency_ms);
  else
    select normalized_username into v_identity from public.social_accounts
    where organisation_id = s.organisation_id and user_id = s.user_id and platform = s.platform and is_current;

    v_detected_user := nullif(trim(coalesce(p_result ->> 'username', '')), '');
    v_platform_match := lower(coalesce(p_result ->> 'platform', '')) = s.platform::text;
    v_username_match := v_detected_user is not null and v_identity is not null
      and private.normalize_username(s.platform, v_detected_user) = v_identity;
    v_activity_match := lower(coalesce(p_result ->> 'activity', '')) = s.activity::text
      or (s.activity in ('share', 'repost') and lower(coalesce(p_result ->> 'activity', '')) in ('share', 'repost'));
    v_completed := coalesce((p_result ->> 'action_completed')::boolean, false);
    v_conf := greatest(0, least(100, coalesce(round((p_result ->> 'confidence')::numeric)::int, 0)));

    if not v_platform_match then v_reasons := v_reasons || ('Platform looks like ' || coalesce(p_result ->> 'platform', 'unknown')); end if;
    if v_detected_user is null then v_reasons := v_reasons || 'No username visible';
    elsif not v_username_match then v_reasons := v_reasons || ('Username @' || v_detected_user || ' does not match the registered identity'); end if;
    if not v_activity_match then v_reasons := v_reasons || ('Activity looks like ' || coalesce(p_result ->> 'activity', 'unknown')); end if;
    if not v_completed then v_reasons := v_reasons || 'Action does not appear completed'; end if;
    if v_conf < o.ai_match_threshold then v_reasons := v_reasons || ('Confidence ' || v_conf || '% is below ' || o.ai_match_threshold || '%'); end if;
    if jsonb_array_length(coalesce(p_result -> 'inconsistencies', '[]'::jsonb)) > 0 then
      v_reasons := v_reasons || 'AI noted possible inconsistencies';
    end if;

    v_decision := case
      when v_platform_match and v_username_match and v_activity_match and v_completed
        and v_conf >= o.ai_match_threshold
        and jsonb_array_length(coalesce(p_result -> 'inconsistencies', '[]'::jsonb)) = 0
        then 'ai_matched'
      when v_conf < o.ai_review_threshold and v_detected_user is null then 'resubmission_required'
      else 'pending_review'
    end;

    insert into public.ai_verifications (
      organisation_id, submission_id, model, succeeded, detected_platform, detected_username, detected_activity,
      action_completed, confidence, post_context, inconsistencies, platform_match, username_match, activity_match,
      decision, decision_reasons, latency_ms, raw
    )
    values (
      s.organisation_id, s.id, p_model, true, left(p_result ->> 'platform', 40), left(v_detected_user, 100),
      left(p_result ->> 'activity', 40), v_completed, v_conf, left(p_result ->> 'post_context', 500),
      array(select left(x, 300) from jsonb_array_elements_text(coalesce(p_result -> 'inconsistencies', '[]'::jsonb)) x limit 10),
      v_platform_match, v_username_match, v_activity_match, v_decision, v_reasons, p_latency_ms, p_result
    );
  end if;

  if v_decision = 'ai_matched' and o.auto_approve_ai_matched then
    update public.submissions set status = 'approved', reviewed_at = now(),
      review_note = 'Auto-approved: AI matched and organisation auto-approval is on'
    where id = s.id;
    perform private.award_points(s.id, null);
    perform private.notify(s.organisation_id, s.user_id, 'Submission approved',
      'Your evidence was verified and points were added.', '/employee/submissions');
    return 'approved';
  end if;

  update public.submissions set status = v_decision where id = s.id;
  if v_decision = 'resubmission_required' then
    perform private.notify(s.organisation_id, s.user_id, 'Please resubmit your evidence',
      'We could not read your screenshot clearly. Upload a clearer one showing your username.', '/employee/submissions');
  else
    perform private.notify_roles(s.organisation_id, private.reviewers(),
      case when v_decision = 'ai_matched' then 'Submission ready to approve' else 'Submission needs review' end,
      'A new submission is waiting in the review queue.', '/admin/submissions/' || s.id);
  end if;
  return v_decision;
end;
$$;

revoke execute on function public.apply_ai_result(uuid, text, boolean, jsonb, text, int) from public, anon, authenticated;
grant execute on function public.apply_ai_result(uuid, text, boolean, jsonb, text, int) to service_role;

-- Reviewer decision (PRD §10.5). Only approval awards points.
create function public.review_submission(p_submission uuid, p_decision public.submission_status, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.submissions; c public.campaigns; v_points int;
begin
  select * into s from public.submissions where id = p_submission for update;
  if s.id is null then raise exception 'Submission not found' using errcode = '22023'; end if;
  perform private.require_role(s.organisation_id, private.reviewers());
  if s.user_id = auth.uid() then
    raise exception 'You cannot review your own submission' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected', 'resubmission_required') then
    raise exception 'Choose approve, reject or request resubmission' using errcode = '22023';
  end if;
  if s.status in ('approved', 'rejected') then
    raise exception 'This submission has already been decided' using errcode = '22023';
  end if;
  select * into c from public.campaigns where id = s.campaign_id;
  if p_decision = 'approved' and c.status = 'cancelled' then
    raise exception 'This campaign was cancelled; no points can be awarded' using errcode = '22023';
  end if;
  if p_decision <> 'approved' and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'Add a note so the employee knows why' using errcode = '22023';
  end if;

  update public.submissions set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
    review_note = nullif(left(trim(coalesce(p_note, '')), 500), '')
  where id = s.id;

  if p_decision = 'approved' then
    v_points := private.award_points(s.id, auth.uid());
  end if;

  perform private.audit(s.organisation_id, 'submission.' || p_decision::text, 'submission', s.id::text,
    jsonb_build_object('points', coalesce(v_points, 0)));
  perform private.notify(s.organisation_id, s.user_id,
    case p_decision when 'approved' then 'Submission approved (+' || v_points || ' points)'
      when 'rejected' then 'Submission rejected' else 'Please resubmit your evidence' end,
    coalesce(nullif(trim(coalesce(p_note, '')), ''), 'Your submission for "' || c.title || '" was reviewed.'),
    '/employee/submissions');
end;
$$;

-- Manual, audited points adjustment (PRD §11.4). Never edits history: adds a new transaction.
create function public.adjust_points(p_org uuid, p_user uuid, p_points int, p_reason text, p_campaign uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.managers());
  if p_user = auth.uid() then raise exception 'You cannot adjust your own points' using errcode = '42501'; end if;
  if p_points = 0 or abs(p_points) > 10000 then raise exception 'Enter a points change between -10000 and 10000' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a reason for the adjustment' using errcode = '22023'; end if;
  if not exists (select 1 from public.organisation_members where organisation_id = p_org and user_id = p_user) then
    raise exception 'Not a member of this organisation' using errcode = '22023';
  end if;
  insert into public.points_transactions (organisation_id, user_id, campaign_id, kind, points, reason, authorised_by)
  values (p_org, p_user, p_campaign, 'adjustment', p_points, left(trim(p_reason), 300), auth.uid());
  perform private.audit(p_org, 'points.adjusted', 'member', p_user::text,
    jsonb_build_object('points', p_points, 'reason', p_reason));
  perform private.notify(p_org, p_user, 'Points adjusted (' || case when p_points > 0 then '+' else '' end || p_points || ')',
    left(trim(p_reason), 300), '/employee');
end;
$$;

-- Lets the server fetch a submission's screenshot for AI processing only while it is processing.
create function public.submission_for_ai(p_submission uuid)
returns table (screenshot_path text, platform public.social_platform, activity public.engagement_activity, registered_username text)
language sql stable security definer set search_path = '' as $$
  select s.screenshot_path, s.platform, s.activity, a.username
  from public.submissions s
  left join public.social_accounts a on a.organisation_id = s.organisation_id and a.user_id = s.user_id
    and a.platform = s.platform and a.is_current
  where s.id = p_submission and s.status = 'processing';
$$;
revoke execute on function public.submission_for_ai(uuid) from public, anon, authenticated;
grant execute on function public.submission_for_ai(uuid) to service_role;

-- ===========================================================================
-- Phase 6: leaderboards, computed from the ledger (PRD §11.3, §12)
-- ===========================================================================
create function public.get_leaderboard(
  p_org uuid,
  p_period text default 'all',          -- all | month | week
  p_campaign uuid default null,
  p_department uuid default null,
  p_limit int default 100
)
returns table (
  rank bigint, user_id uuid, full_name text, department text, points bigint, verified bigint, is_me boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare v_since timestamptz;
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  v_since := case p_period
    when 'month' then date_trunc('month', now())
    when 'week' then date_trunc('week', now())
    else '-infinity'::timestamptz end;

  return query
  with totals as (
    select t.user_id, sum(t.points)::bigint as pts,
      count(*) filter (where t.kind = 'award')::bigint as verified
    from public.points_transactions t
    left join public.campaigns c on c.id = t.campaign_id
    where t.organisation_id = p_org
      and t.created_at >= v_since
      and (p_campaign is null or t.campaign_id = p_campaign)
      and (c.id is null or c.status <> 'cancelled')
    group by t.user_id
  )
  select rank() over (order by tt.pts desc, tt.verified desc), m.user_id, p.full_name, d.name,
    tt.pts, tt.verified, m.user_id = auth.uid()
  from totals tt
  join public.organisation_members m on m.organisation_id = p_org and m.user_id = tt.user_id
  join public.profiles p on p.id = m.user_id
  left join public.departments d on d.id = m.department_id
  where m.status = 'active' and (p_department is null or m.department_id = p_department)
  order by 1, p.full_name
  limit greatest(1, least(p_limit, 500));
end;
$$;

create function public.get_department_leaderboard(p_org uuid, p_campaign uuid default null)
returns table (department_id uuid, department text, members bigint, participants bigint, points bigint, verified bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  return query
  select d.id, d.name,
    (select count(*) from public.organisation_members m where m.department_id = d.id and m.status = 'active'),
    count(distinct t.user_id),
    coalesce(sum(t.points), 0)::bigint,
    count(t.id) filter (where t.kind = 'award')
  from public.departments d
  left join public.organisation_members m on m.department_id = d.id and m.status = 'active'
  left join public.points_transactions t on t.user_id = m.user_id and t.organisation_id = p_org
    and (p_campaign is null or t.campaign_id = p_campaign)
    and not exists (select 1 from public.campaigns c where c.id = t.campaign_id and c.status = 'cancelled')
  where d.organisation_id = p_org
  group by d.id, d.name
  order by 5 desc, d.name;
end;
$$;

-- Employee's own performance summary (PRD §12.4).
create function public.get_my_stats(p_org uuid)
returns table (total_points bigint, rank bigint, approved bigint, pending bigint, rejected bigint, campaigns bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  return query
  select
    coalesce((select sum(points) from public.points_transactions where organisation_id = p_org and user_id = auth.uid()), 0)::bigint,
    (select l.rank from public.get_leaderboard(p_org, 'all', null, null, 500) l where l.user_id = auth.uid()),
    (select count(*) from public.submissions where organisation_id = p_org and user_id = auth.uid() and status = 'approved'),
    (select count(*) from public.submissions where organisation_id = p_org and user_id = auth.uid() and status in ('processing', 'ai_matched', 'pending_review')),
    (select count(*) from public.submissions where organisation_id = p_org and user_id = auth.uid() and status in ('rejected', 'resubmission_required')),
    (select count(distinct campaign_id) from public.submissions where organisation_id = p_org and user_id = auth.uid());
end;
$$;

-- ===========================================================================
-- Phase 7: rewards and analytics
-- ===========================================================================
create function public.announce_winners(p_campaign uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare c public.campaigns; r record; w record; v_count int := 0;
begin
  select * into c from public.campaigns where id = p_campaign;
  if c.id is null then raise exception 'Campaign not found' using errcode = '22023'; end if;
  perform private.require_role(c.organisation_id, private.campaigners());
  if c.status = 'cancelled' then raise exception 'This campaign was cancelled' using errcode = '22023'; end if;
  if not exists (select 1 from public.rewards where campaign_id = p_campaign) then
    raise exception 'Add rewards for this campaign first' using errcode = '22023';
  end if;

  for r in select * from public.rewards where campaign_id = p_campaign order by position loop
    if exists (select 1 from public.reward_winners where reward_id = r.id) then continue; end if;
    select l.user_id, l.points into w
    from (
      select t.user_id, sum(t.points)::int as points, row_number() over (order by sum(t.points) desc, min(t.created_at)) as pos
      from public.points_transactions t
      join public.organisation_members m on m.organisation_id = t.organisation_id and m.user_id = t.user_id and m.status = 'active'
      where t.campaign_id = p_campaign
      group by t.user_id
      having sum(t.points) > 0
    ) l where l.pos = r.position;
    if w.user_id is null then continue; end if;
    insert into public.reward_winners (organisation_id, reward_id, campaign_id, user_id, position, points, announced_by)
    values (c.organisation_id, r.id, p_campaign, w.user_id, r.position, w.points, auth.uid());
    perform private.notify(c.organisation_id, w.user_id, 'Congratulations! You won ' || r.name,
      'You finished #' || r.position || ' in ' || c.title || '.', '/employee/rewards');
    v_count := v_count + 1;
  end loop;

  perform private.audit(c.organisation_id, 'rewards.announced', 'campaign', p_campaign::text, jsonb_build_object('winners', v_count));
  return v_count;
end;
$$;

create function public.mark_reward_paid(p_winner uuid, p_paid_at date, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare w public.reward_winners;
begin
  select * into w from public.reward_winners where id = p_winner for update;
  if w.id is null then raise exception 'Winner not found' using errcode = '22023'; end if;
  perform private.require_role(w.organisation_id, private.managers());
  update public.reward_winners set status = 'paid', paid_at = coalesce(p_paid_at, current_date),
    payment_note = nullif(left(trim(coalesce(p_note, '')), 500), ''), confirmed_by = auth.uid()
  where id = p_winner;
  perform private.audit(w.organisation_id, 'reward.paid', 'reward_winner', p_winner::text);
end;
$$;

create function public.get_org_analytics(p_org uuid, p_campaign uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.require_role(p_org, private.reviewers());
  select jsonb_build_object(
    'employees', (select count(*) from public.organisation_members where organisation_id = p_org and status = 'active'),
    'participants', (select count(distinct user_id) from public.submissions where organisation_id = p_org and (p_campaign is null or campaign_id = p_campaign)),
    'submissions', (select count(*) from public.submissions where organisation_id = p_org and (p_campaign is null or campaign_id = p_campaign)),
    'ai_matched', (select count(*) from public.ai_verifications a join public.submissions s on s.id = a.submission_id
      where a.organisation_id = p_org and a.decision = 'ai_matched' and (p_campaign is null or s.campaign_id = p_campaign)),
    'approved', (select count(*) from public.submissions where organisation_id = p_org and status = 'approved' and (p_campaign is null or campaign_id = p_campaign)),
    'rejected', (select count(*) from public.submissions where organisation_id = p_org and status in ('rejected', 'resubmission_required') and (p_campaign is null or campaign_id = p_campaign)),
    'pending', (select count(*) from public.submissions where organisation_id = p_org and status in ('processing', 'ai_matched', 'pending_review') and (p_campaign is null or campaign_id = p_campaign)),
    'points', (select coalesce(sum(points), 0) from public.points_transactions where organisation_id = p_org and (p_campaign is null or campaign_id = p_campaign)),
    'campaigns', (select count(*) from public.campaigns where organisation_id = p_org and status <> 'draft'),
    'active_campaigns', (select count(*) from public.campaigns where organisation_id = p_org and status = 'active'),
    'completed_campaigns', (select count(*) from public.campaigns where organisation_id = p_org and status = 'completed')
  ) into v;
  return v;
end;
$$;

-- ===========================================================================
-- Platform administration (PRD §5.4): aggregates only, no access to evidence
-- ===========================================================================
create function public.platform_overview()
returns table (
  organisation_id uuid, name text, status public.org_status, industry text, company_size public.company_size,
  owner_email text, members bigint, employees bigint, admins bigint, campaigns bigint, active_campaigns bigint,
  submissions bigint, ai_checks bigint, last_activity timestamptz, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'Platform administrators only' using errcode = '42501';
  end if;
  return query
  select o.id, o.name, o.status, o.industry, o.company_size, o.business_email,
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active'),
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active' and m.role = 'employee'),
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active' and m.role <> 'employee'),
    (select count(*) from public.campaigns c where c.organisation_id = o.id),
    (select count(*) from public.campaigns c where c.organisation_id = o.id and c.status = 'active'),
    (select count(*) from public.submissions s where s.organisation_id = o.id),
    (select count(*) from public.ai_verifications a where a.organisation_id = o.id and a.succeeded),
    greatest(o.updated_at, (select max(submitted_at) from public.submissions s where s.organisation_id = o.id)),
    o.created_at
  from public.organisations o
  order by o.created_at desc;
end;
$$;

create function public.platform_ai_usage(p_days int default 30)
returns table (day date, checks bigint, failures bigint, avg_latency_ms int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'Platform administrators only' using errcode = '42501';
  end if;
  return query
  select a.created_at::date, count(*) filter (where a.succeeded), count(*) filter (where not a.succeeded and a.error <> 'skipped'),
    avg(a.latency_ms)::int
  from public.ai_verifications a
  where a.created_at >= now() - make_interval(days => greatest(1, least(p_days, 365)))
  group by 1 order by 1;
end;
$$;

create function public.set_organisation_status(p_org uuid, p_status public.org_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then
    raise exception 'Platform administrators only' using errcode = '42501';
  end if;
  update public.organisations set status = p_status where id = p_org;
  insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id, metadata)
  values (null, auth.uid(), 'platform.organisation.' || p_status::text, 'organisation', p_org::text,
    jsonb_build_object('reason', p_reason));
end;
$$;

-- Executable by signed-in users (each function checks its own permissions).
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_invitations(uuid, jsonb),
  public.revoke_invitation(uuid),
  public.accept_invitation(text),
  public.update_member(uuid, public.org_role, public.member_status, uuid, boolean, text, text),
  public.get_team(uuid),
  public.set_social_account(uuid, public.social_platform, text),
  public.review_social_account(uuid, boolean),
  public.set_campaign_status(uuid, public.campaign_status),
  public.create_submission(uuid, text, text, text),
  public.review_submission(uuid, public.submission_status, text),
  public.adjust_points(uuid, uuid, int, text, uuid),
  public.get_leaderboard(uuid, text, uuid, uuid, int),
  public.get_department_leaderboard(uuid, uuid),
  public.get_my_stats(uuid),
  public.announce_winners(uuid),
  public.mark_reward_paid(uuid, date, text),
  public.get_org_analytics(uuid, uuid),
  public.platform_overview(),
  public.platform_ai_usage(int),
  public.set_organisation_status(uuid, public.org_status, text)
to authenticated;
-- The join page looks up an invitation before the visitor has an account.
grant execute on function public.get_invitation(text) to anon, authenticated;

-- Private helpers used inside policies and functions.
revoke all on all functions in schema private from public;
grant execute on function
  private.is_super_admin(), private.has_org_role(uuid, public.org_role[]), private.is_org_member(uuid),
  private.shares_org_with(uuid), private.can_see_campaign(uuid), private.campaign_editable(uuid),
  private.managers(), private.campaigners(), private.reviewers()
to authenticated;
