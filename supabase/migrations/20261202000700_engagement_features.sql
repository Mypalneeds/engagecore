-- Engagement features: ready-to-post captions, campaign templates, AI writing limits, auto-close and
-- reminders, streaks and badges, department battles, points store, shout-out wall, impact and weekly
-- reports, custom branding and Slack/Teams integrations.
-- Run after 20261202000600_public_campaigns.sql.

-- ===========================================================================
-- Organisation settings: branding and impact assumptions
-- ===========================================================================
alter table public.organisations
  add column brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column logo_path text check (logo_path is null or char_length(logo_path) <= 300),
  add column avg_audience int not null default 300 check (avg_audience between 1 and 10000000),
  add column cpm numeric(12, 2) not null default 5 check (cpm >= 0),
  add column cpc numeric(12, 2) not null default 0.5 check (cpc >= 0);

grant update (brand_color, logo_path, avg_audience, cpm, cpc) on public.organisations to authenticated;

-- Branding is shown on public campaign pages too.
create or replace function public.get_public_campaign(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'description', c.description,
    'rules', c.rules,
    'status', c.status,
    'starts_at', c.starts_at,
    'ends_at', c.ends_at,
    'organisation_name', o.name,
    'brand_color', o.brand_color,
    'logo_path', o.logo_path,
    'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'storage_path', m.storage_path, 'url', m.url, 'caption', m.caption)
                        order by m.position, m.created_at) from public.campaign_media m where m.campaign_id = c.id), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('platform', p.platform, 'activity', ch.activity, 'points', ch.points)
                        order by ch.points desc) from public.challenges ch join public.campaign_posts p on p.id = ch.post_id
                        where ch.campaign_id = c.id), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'position', r.position, 'value', r.value, 'currency', r.currency, 'reward_type', r.reward_type)
                        order by r.position) from public.rewards r where r.campaign_id = c.id), '[]'::jsonb),
    'participants', (select count(distinct s.user_id) from public.submissions s where s.campaign_id = c.id)
  )
  from public.campaigns c
  join public.organisations o on o.id = c.organisation_id
  where c.public_slug = p_slug and c.is_public
    and c.status in ('active', 'paused', 'completed') and o.status = 'active';
$$;

-- Slack / Microsoft Teams webhooks. Kept out of the organisations row so ordinary members can't read them.
create table public.org_integrations (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  slack_webhook_url text check (slack_webhook_url is null or slack_webhook_url ~ '^https://hooks\.slack\.com/'),
  teams_webhook_url text check (teams_webhook_url is null or teams_webhook_url ~ '^https://[A-Za-z0-9.-]+/'),
  updated_at timestamptz not null default now()
);
alter table public.org_integrations enable row level security;
create policy "managers read integrations" on public.org_integrations for select to authenticated
  using (private.has_org_role(organisation_id, private.managers()));
create policy "managers add integrations" on public.org_integrations for insert to authenticated
  with check (private.has_org_role(organisation_id, private.managers()));
create policy "managers change integrations" on public.org_integrations for update to authenticated
  using (private.has_org_role(organisation_id, private.managers()))
  with check (private.has_org_role(organisation_id, private.managers()));
revoke all on public.org_integrations from anon;

-- ===========================================================================
-- Ready-to-post captions and campaign templates
-- ===========================================================================
create table public.campaign_captions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  platform public.social_platform,
  body text not null check (char_length(trim(body)) between 2 and 2200),
  hashtags text check (hashtags is null or char_length(hashtags) <= 500),
  created_at timestamptz not null default now()
);
create index campaign_captions_campaign_idx on public.campaign_captions (campaign_id, created_at);
alter table public.campaign_captions enable row level security;
create policy "read captions of visible campaigns" on public.campaign_captions for select to authenticated
  using (private.can_see_campaign(campaign_id));
create policy "campaigners add captions" on public.campaign_captions for insert to authenticated
  with check (private.campaign_editable(campaign_id)
    and organisation_id = (select organisation_id from public.campaigns where id = campaign_id));
create policy "campaigners delete captions" on public.campaign_captions for delete to authenticated
  using (private.campaign_editable(campaign_id));
revoke all on public.campaign_captions from anon;

-- A template's challenge plan: when a post is added, a challenge is created for each planned activity.
alter table public.campaigns
  add column challenge_plan jsonb not null default '[]'::jsonb check (jsonb_typeof(challenge_plan) = 'array');

-- ===========================================================================
-- AI writing: a per-organisation daily cap so one workspace can't exhaust the shared Groq quota
-- ===========================================================================
create table public.ai_text_requests (
  id bigint generated always as identity primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('campaign', 'captions')),
  created_at timestamptz not null default now()
);
create index ai_text_requests_org_idx on public.ai_text_requests (organisation_id, created_at);
alter table public.ai_text_requests enable row level security;
revoke all on public.ai_text_requests from anon, authenticated;

create function public.log_ai_text_request(p_org uuid, p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.campaigners());
  if (select count(*) from public.ai_text_requests where organisation_id = p_org and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Daily AI writing limit reached. Try again tomorrow.' using errcode = '22023';
  end if;
  insert into public.ai_text_requests (organisation_id, user_id, kind) values (p_org, auth.uid(), p_kind);
end;
$$;

-- ===========================================================================
-- Auto-close campaigns at their end date, announce winners, and reminders
-- ===========================================================================
-- Winner selection shared by the manual button and the automatic close.
create function private.announce_winners_for(p_campaign uuid, p_actor uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare c public.campaigns; r record; w record; v_count int := 0;
begin
  select * into c from public.campaigns where id = p_campaign;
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
    values (c.organisation_id, r.id, p_campaign, w.user_id, r.position, w.points, p_actor);
    perform private.notify(c.organisation_id, w.user_id, 'Congratulations! You won ' || r.name,
      'You finished #' || r.position || ' in ' || c.title || '.', '/employee/rewards');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.announce_winners(p_campaign uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare c public.campaigns; v_count int;
begin
  select * into c from public.campaigns where id = p_campaign;
  if c.id is null then raise exception 'Campaign not found' using errcode = '22023'; end if;
  perform private.require_role(c.organisation_id, private.campaigners());
  if c.status = 'cancelled' then raise exception 'This campaign was cancelled' using errcode = '22023'; end if;
  if not exists (select 1 from public.rewards where campaign_id = p_campaign) then
    raise exception 'Add rewards for this campaign first' using errcode = '22023';
  end if;
  v_count := private.announce_winners_for(p_campaign, auth.uid());
  perform private.audit(c.organisation_id, 'rewards.announced', 'campaign', p_campaign::text, jsonb_build_object('winners', v_count));
  return v_count;
end;
$$;

-- Closes every active or paused campaign past its end date (optionally for one organisation).
create function private.close_due(p_org uuid)
returns table (closed_id uuid, closed_org uuid, closed_title text, closed_winners int)
language plpgsql security definer set search_path = '' as $$
declare c public.campaigns; v_winners int;
begin
  for c in
    select * from public.campaigns x
    where x.status in ('active', 'paused') and x.ends_at < now() and (p_org is null or x.organisation_id = p_org)
    for update skip locked
  loop
    update public.campaigns set status = 'completed' where id = c.id;
    v_winners := private.announce_winners_for(c.id, null);
    insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id, metadata)
    values (c.organisation_id, null, 'campaign.auto_completed', 'campaign', c.id::text, jsonb_build_object('winners', v_winners));
    -- Tell everyone who took part how it ended.
    insert into public.notifications (organisation_id, user_id, title, body, link)
    select c.organisation_id, s.user_id, c.title || ' has ended',
      case when v_winners > 0 then 'Winners have been announced. See the final leaderboard.' else 'Thanks for taking part. See the final leaderboard.' end,
      '/employee/campaigns/' || c.id
    from (select distinct user_id from public.submissions where campaign_id = c.id) s;
    perform private.notify_roles(c.organisation_id, private.campaigners(), c.title || ' closed automatically',
      case when v_winners > 0 then v_winners || ' winner(s) announced.' else 'Add rewards and announce winners if you have prizes.' end,
      '/admin/campaigns/' || c.id);
    closed_id := c.id; closed_org := c.organisation_id; closed_title := c.title; closed_winners := v_winners;
    return next;
  end loop;
end;
$$;

-- Reminders: "you haven't joined yet" three days after launch, and "ends in 2 days". Each is sent once.
create table public.campaign_reminders (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('not_started', 'ending_soon')),
  sent_at timestamptz not null default now(),
  primary key (campaign_id, user_id, kind)
);
alter table public.campaign_reminders enable row level security;
revoke all on public.campaign_reminders from anon, authenticated;

create function private.send_reminders(p_org uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare v_count int := 0; n int;
begin
  with due as (
    select c.id, c.organisation_id, c.title, m.user_id,
      case when c.ends_at < now() + interval '2 days' then 'ending_soon' else 'not_started' end as kind
    from public.campaigns c
    join public.organisation_members m on m.organisation_id = c.organisation_id and m.status = 'active'
    where c.status = 'active' and c.ends_at > now()
      and (p_org is null or c.organisation_id = p_org)
      and m.role::text in ('employee', 'participant')
      and (m.role::text <> 'participant' or c.is_public)
      and (cardinality(c.department_ids) = 0 or m.department_id = any (c.department_ids))
      and (c.ends_at < now() + interval '2 days' or c.published_at < now() - interval '3 days')
      and not exists (select 1 from public.submissions s where s.campaign_id = c.id and s.user_id = m.user_id)
  ), fresh as (
    insert into public.campaign_reminders (campaign_id, user_id, kind)
    select id, user_id, kind from due
    on conflict do nothing
    returning campaign_id, user_id, kind
  )
  insert into public.notifications (organisation_id, user_id, title, body, link)
  select d.organisation_id, f.user_id,
    case when f.kind = 'ending_soon' then d.title || ' ends in less than 2 days' else 'You haven''t joined ' || d.title || ' yet' end,
    case when f.kind = 'ending_soon' then 'There''s still time to earn points. It only takes a minute.' else 'Open the campaign, pick a challenge and start earning points.' end,
    '/employee/campaigns/' || d.id
  from fresh f join (select distinct id, organisation_id, title from due) d on d.id = f.campaign_id;
  get diagnostics n = row_count;
  v_count := v_count + n;
  return v_count;
end;
$$;

-- Lets the organisation dashboard catch up on its own campaigns, so closing never depends on the cron alone.
create function public.run_org_jobs(p_org uuid)
returns table (campaign_id uuid, title text, winners int)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.reviewers());
  perform private.send_reminders(p_org);
  return query select d.closed_id, d.closed_title, d.closed_winners from private.close_due(p_org) d;
end;
$$;

-- Daily job for the scheduler (service role only).
create function public.run_daily_jobs()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_closed jsonb; v_reminders int;
begin
  select coalesce(jsonb_agg(jsonb_build_object('campaign_id', d.closed_id, 'organisation_id', d.closed_org,
    'title', d.closed_title, 'winners', d.closed_winners)), '[]'::jsonb)
  into v_closed from private.close_due(null) d;
  v_reminders := private.send_reminders(null);
  return jsonb_build_object('closed', v_closed, 'reminders', v_reminders);
end;
$$;

-- ===========================================================================
-- Streaks and badges
-- ===========================================================================
create function public.get_member_achievements(p_org uuid, p_user uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := coalesce(p_user, auth.uid()); v jsonb;
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  if not exists (select 1 from public.organisation_members where organisation_id = p_org and user_id = v_user) then
    raise exception 'Member not found' using errcode = '22023';
  end if;

  with weeks as (
    select distinct date_trunc('week', submitted_at) as wk
    from public.submissions where organisation_id = p_org and user_id = v_user and status = 'approved'
  ), grouped as (
    select wk, wk - (row_number() over (order by wk)) * interval '1 week' as grp from weeks
  ), runs as (
    select max(wk) as last_wk, count(*)::int as len from grouped group by grp
  )
  select jsonb_build_object(
    'current_streak', coalesce((select len from runs where last_wk >= date_trunc('week', now()) - interval '1 week' order by last_wk desc limit 1), 0),
    'best_streak', coalesce((select max(len) from runs), 0),
    'active_this_week', exists (select 1 from weeks where wk = date_trunc('week', now())),
    'approved', (select count(*) from public.submissions where organisation_id = p_org and user_id = v_user and status = 'approved'),
    'platforms', (select count(distinct platform) from public.submissions where organisation_id = p_org and user_id = v_user and status = 'approved'),
    'campaigns', (select count(distinct campaign_id) from public.submissions where organisation_id = p_org and user_id = v_user and status = 'approved'),
    'wins', (select count(*) from public.reward_winners where organisation_id = p_org and user_id = v_user),
    'clicks', (select count(*) from public.post_clicks k join public.campaign_posts p on p.id = k.post_id
               where p.organisation_id = p_org and k.user_id = v_user),
    'month_rank', (select l.rank from public.get_leaderboard(p_org, 'month', null, null, 500) l where l.user_id = v_user)
  ) into v;
  return v;
end;
$$;

-- ===========================================================================
-- Department battles: head-to-head, scored on points per active member so team size doesn't decide it
-- ===========================================================================
create table public.department_battles (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  department_a uuid not null references public.departments (id) on delete cascade,
  department_b uuid not null references public.departments (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (department_a <> department_b),
  check (ends_at > starts_at)
);
create index department_battles_org_idx on public.department_battles (organisation_id, ends_at desc);
alter table public.department_battles enable row level security;
create policy "members read battles" on public.department_battles for select to authenticated
  using (private.is_org_member(organisation_id));
create policy "campaigners delete battles" on public.department_battles for delete to authenticated
  using (private.has_org_role(organisation_id, private.campaigners()));
revoke all on public.department_battles from anon;

create function public.create_battle(p_org uuid, p_title text, p_a uuid, p_b uuid, p_ends_at timestamptz, p_campaign uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_a text; v_b text;
begin
  perform private.require_role(p_org, private.campaigners());
  select name into v_a from public.departments where id = p_a and organisation_id = p_org;
  select name into v_b from public.departments where id = p_b and organisation_id = p_org;
  if v_a is null or v_b is null or p_a = p_b then
    raise exception 'Choose two different departments' using errcode = '22023';
  end if;
  if p_ends_at <= now() then raise exception 'The battle must end in the future' using errcode = '22023'; end if;
  if p_campaign is not null and not exists (select 1 from public.campaigns where id = p_campaign and organisation_id = p_org) then
    raise exception 'Campaign not found' using errcode = '22023';
  end if;
  insert into public.department_battles (organisation_id, title, department_a, department_b, campaign_id, ends_at, created_by)
  values (p_org, left(trim(p_title), 120), p_a, p_b, p_campaign, p_ends_at, auth.uid())
  returning id into v_id;
  insert into public.notifications (organisation_id, user_id, title, body, link)
  select p_org, m.user_id, 'Battle on: ' || v_a || ' vs ' || v_b,
    trim(p_title) || '. Every point you earn counts for your department.', '/employee/leaderboard'
  from public.organisation_members m
  where m.organisation_id = p_org and m.status = 'active' and m.department_id in (p_a, p_b);
  perform private.audit(p_org, 'battle.created', 'department_battle', v_id::text);
  return v_id;
end;
$$;

create function public.get_battles(p_org uuid)
returns table (
  id uuid, title text, campaign_id uuid, starts_at timestamptz, ends_at timestamptz,
  a_id uuid, a_name text, a_members bigint, a_points bigint,
  b_id uuid, b_name text, b_members bigint, b_points bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  return query
  with side as (
    select b.id as battle_id, d.id as dept_id, d.name,
      (select count(*) from public.organisation_members m where m.department_id = d.id and m.status = 'active') as members,
      coalesce((select sum(t.points) from public.points_transactions t
        join public.organisation_members m on m.organisation_id = t.organisation_id and m.user_id = t.user_id
        where t.organisation_id = p_org and m.department_id = d.id and m.status = 'active'
          and t.created_at between b.starts_at and b.ends_at
          and (b.campaign_id is null or t.campaign_id = b.campaign_id)), 0)::bigint as pts
    from public.department_battles b
    join public.departments d on d.id in (b.department_a, b.department_b)
    where b.organisation_id = p_org
  )
  select b.id, b.title, b.campaign_id, b.starts_at, b.ends_at,
    sa.dept_id, sa.name, sa.members, sa.pts,
    sb.dept_id, sb.name, sb.members, sb.pts
  from public.department_battles b
  join side sa on sa.battle_id = b.id and sa.dept_id = b.department_a
  join side sb on sb.battle_id = b.id and sb.dept_id = b.department_b
  where b.organisation_id = p_org
  order by (b.ends_at > now()) desc, b.ends_at desc
  limit 30;
end;
$$;

-- ===========================================================================
-- Points store: spend points on prizes. Spending never lowers leaderboard points.
-- ===========================================================================
create table public.store_items (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  cost int not null check (cost between 1 and 1000000),
  stock int check (stock is null or stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index store_items_org_idx on public.store_items (organisation_id, active, cost);
alter table public.store_items enable row level security;
create policy "members read store" on public.store_items for select to authenticated
  using (private.is_org_member(organisation_id));
create policy "managers add store items" on public.store_items for insert to authenticated
  with check (private.has_org_role(organisation_id, private.managers()));
create policy "managers change store items" on public.store_items for update to authenticated
  using (private.has_org_role(organisation_id, private.managers()))
  with check (private.has_org_role(organisation_id, private.managers()));
revoke all on public.store_items from anon;
revoke update on public.store_items from authenticated;
grant update (name, description, cost, stock, active) on public.store_items to authenticated;

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  item_id uuid not null references public.store_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item_name text not null,
  cost int not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'fulfilled', 'rejected')),
  note text check (note is null or char_length(note) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index redemptions_org_idx on public.redemptions (organisation_id, status, created_at desc);
create index redemptions_user_idx on public.redemptions (user_id, created_at desc);
alter table public.redemptions enable row level security;
create policy "read own or manage redemptions" on public.redemptions for select to authenticated
  using (user_id = (select auth.uid()) or private.has_org_role(organisation_id, private.managers()));
revoke all on public.redemptions from anon;
revoke insert, update, delete on public.redemptions from authenticated;

create function private.points_balance(p_org uuid, p_user uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(points) from public.points_transactions where organisation_id = p_org and user_id = p_user), 0)
       - coalesce((select sum(cost) from public.redemptions where organisation_id = p_org and user_id = p_user and status <> 'rejected'), 0);
$$;

create function public.get_my_balance(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'earned', coalesce((select sum(points) from public.points_transactions where organisation_id = p_org and user_id = auth.uid()), 0),
    'spent', coalesce((select sum(cost) from public.redemptions where organisation_id = p_org and user_id = auth.uid() and status <> 'rejected'), 0),
    'balance', private.points_balance(p_org, auth.uid()));
end;
$$;

create function public.redeem_item(p_item uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.store_items; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into i from public.store_items where id = p_item for update;
  if i.id is null or not i.active then raise exception 'This item is not available' using errcode = '22023'; end if;
  if not private.is_org_member(i.organisation_id) then
    raise exception 'You are not a member of this organisation' using errcode = '42501';
  end if;
  if i.stock is not null and i.stock < 1 then raise exception 'This item is out of stock' using errcode = '22023'; end if;
  -- Serialise a member's redemptions so two quick clicks can't overspend.
  perform pg_advisory_xact_lock(hashtextextended(i.organisation_id::text || auth.uid()::text, 0));
  if private.points_balance(i.organisation_id, auth.uid()) < i.cost then
    raise exception 'You don''t have enough points for this yet' using errcode = '22023';
  end if;
  insert into public.redemptions (organisation_id, item_id, user_id, item_name, cost)
  values (i.organisation_id, i.id, auth.uid(), i.name, i.cost) returning id into v_id;
  if i.stock is not null then update public.store_items set stock = stock - 1 where id = i.id; end if;
  perform private.notify_roles(i.organisation_id, private.managers(), 'New points store request',
    (select coalesce(nullif(full_name, ''), email) from public.profiles where id = auth.uid()) || ' redeemed ' || i.name || '.', '/admin/store');
  perform private.audit(i.organisation_id, 'store.redeemed', 'redemption', v_id::text, jsonb_build_object('cost', i.cost));
  return v_id;
end;
$$;

create function public.decide_redemption(p_redemption uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.redemptions;
begin
  select * into r from public.redemptions where id = p_redemption for update;
  if r.id is null then raise exception 'Request not found' using errcode = '22023'; end if;
  perform private.require_role(r.organisation_id, private.managers());
  if p_status not in ('approved', 'fulfilled', 'rejected') then raise exception 'Invalid status' using errcode = '22023'; end if;
  if r.status in ('fulfilled', 'rejected') then raise exception 'This request is already closed' using errcode = '22023'; end if;
  update public.redemptions set status = p_status, note = nullif(left(trim(coalesce(p_note, '')), 500), ''),
    decided_by = auth.uid(), decided_at = now()
  where id = p_redemption;
  if p_status = 'rejected' then
    update public.store_items set stock = stock + 1 where id = r.item_id and stock is not null;
  end if;
  perform private.notify(r.organisation_id, r.user_id,
    case p_status when 'rejected' then 'Your request for ' || r.item_name || ' was declined'
      when 'fulfilled' then r.item_name || ' is on its way'
      else 'Your request for ' || r.item_name || ' was approved' end,
    case when p_status = 'rejected' then 'Your ' || r.cost || ' points have been returned.' else nullif(trim(coalesce(p_note, '')), '') end,
    '/employee/store');
  perform private.audit(r.organisation_id, 'store.' || p_status, 'redemption', p_redemption::text);
end;
$$;

-- ===========================================================================
-- Shout-out wall
-- ===========================================================================
create table public.shoutouts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid references auth.users (id) on delete cascade,
  message text not null check (char_length(trim(message)) between 2 and 500),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index shoutouts_org_idx on public.shoutouts (organisation_id, created_at desc);
alter table public.shoutouts enable row level security;
revoke all on public.shoutouts from anon;
revoke insert, update, delete on public.shoutouts from authenticated;
create policy "staff read shoutouts" on public.shoutouts for select to authenticated
  using (private.has_org_role(organisation_id, array['owner', 'admin', 'marketing_manager', 'reviewer', 'employee']::public.org_role[]));

-- Staff only: public participants are outsiders and don't see internal names.
create function private.require_staff(p_org uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, array['owner', 'admin', 'marketing_manager', 'reviewer', 'employee']::public.org_role[]);
end;
$$;

create function public.post_shoutout(p_org uuid, p_message text, p_recipient uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_author text;
begin
  perform private.require_staff(p_org);
  if p_recipient is not null and not exists (
    select 1 from public.organisation_members where organisation_id = p_org and user_id = p_recipient and status = 'active'
  ) then
    raise exception 'That person is not in your organisation' using errcode = '22023';
  end if;
  if (select count(*) from public.shoutouts where author_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'You''ve posted a lot in the last hour. Try again later.' using errcode = '22023';
  end if;
  insert into public.shoutouts (organisation_id, author_id, recipient_id, message)
  values (p_org, auth.uid(), p_recipient, trim(p_message)) returning id into v_id;
  if p_recipient is not null and p_recipient <> auth.uid() then
    select coalesce(nullif(full_name, ''), 'A colleague') into v_author from public.profiles where id = auth.uid();
    perform private.notify(p_org, p_recipient, v_author || ' gave you a shout-out', left(trim(p_message), 140), '/employee/wall');
  end if;
  return v_id;
end;
$$;

create function public.moderate_shoutout(p_shoutout uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.shoutouts;
begin
  select * into s from public.shoutouts where id = p_shoutout;
  if s.id is null then raise exception 'Not found' using errcode = '22023'; end if;
  if p_action = 'delete' then
    if s.author_id <> auth.uid() then perform private.require_role(s.organisation_id, private.campaigners()); end if;
    delete from public.shoutouts where id = p_shoutout;
  elsif p_action in ('pin', 'unpin') then
    perform private.require_role(s.organisation_id, private.campaigners());
    update public.shoutouts set pinned = (p_action = 'pin') where id = p_shoutout;
  else
    raise exception 'Invalid action' using errcode = '22023';
  end if;
end;
$$;

-- Wall feed: shout-outs, winners and campaign launches, newest first, pinned items on top.
create function public.get_wall(p_org uuid, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.require_staff(p_org);
  select coalesce(jsonb_agg(x order by (x ->> 'pinned')::boolean desc, x ->> 'at' desc), '[]'::jsonb) into v
  from (
    select x from (
      select jsonb_build_object('kind', 'shoutout', 'id', s.id, 'at', s.created_at, 'pinned', s.pinned,
        'author_id', s.author_id, 'author', coalesce(nullif(pa.full_name, ''), 'A colleague'),
        'recipient', pr.full_name, 'message', s.message) as x
      from public.shoutouts s
      join public.profiles pa on pa.id = s.author_id
      left join public.profiles pr on pr.id = s.recipient_id
      where s.organisation_id = p_org
      union all
      select jsonb_build_object('kind', 'winner', 'id', w.id, 'at', w.announced_at, 'pinned', false,
        'name', p.full_name, 'reward', r.name, 'position', w.position, 'campaign', c.title, 'campaign_id', c.id)
      from public.reward_winners w
      join public.rewards r on r.id = w.reward_id
      join public.profiles p on p.id = w.user_id
      left join public.campaigns c on c.id = w.campaign_id
      where w.organisation_id = p_org
      union all
      select jsonb_build_object('kind', 'launch', 'id', c.id, 'at', c.published_at, 'pinned', false,
        'campaign', c.title, 'campaign_id', c.id)
      from public.campaigns c
      where c.organisation_id = p_org and c.published_at is not null and c.status <> 'cancelled'
    ) all_items
    order by (x ->> 'pinned')::boolean desc, x ->> 'at' desc
    limit greatest(1, least(p_limit, 100))
  ) t;
  return v;
end;
$$;

-- ===========================================================================
-- Impact and period reports
-- ===========================================================================
create function private.period_report(p_org uuid, p_from timestamptz, p_to timestamptz, p_campaign uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'organisation', (select name from public.organisations where id = p_org),
    'activities', coalesce((select jsonb_object_agg(activity, n) from (
        select s.activity, count(*) as n from public.submissions s
        where s.organisation_id = p_org and s.status = 'approved'
          and s.submitted_at >= p_from and s.submitted_at < p_to and (p_campaign is null or s.campaign_id = p_campaign)
        group by s.activity) a), '{}'::jsonb),
    'submissions', (select count(*) from public.submissions s where s.organisation_id = p_org
        and s.submitted_at >= p_from and s.submitted_at < p_to and (p_campaign is null or s.campaign_id = p_campaign)),
    'approved', (select count(*) from public.submissions s where s.organisation_id = p_org and s.status = 'approved'
        and s.submitted_at >= p_from and s.submitted_at < p_to and (p_campaign is null or s.campaign_id = p_campaign)),
    'participants', (select count(distinct s.user_id) from public.submissions s where s.organisation_id = p_org
        and s.submitted_at >= p_from and s.submitted_at < p_to and (p_campaign is null or s.campaign_id = p_campaign)),
    'points', (select coalesce(sum(t.points), 0) from public.points_transactions t where t.organisation_id = p_org
        and t.created_at >= p_from and t.created_at < p_to and (p_campaign is null or t.campaign_id = p_campaign)),
    'clicks', (select count(*) from public.post_clicks k join public.campaign_posts cp on cp.id = k.post_id
        where cp.organisation_id = p_org and k.clicked_at >= p_from and k.clicked_at < p_to
          and (p_campaign is null or cp.campaign_id = p_campaign)),
    'new_members', (select count(*) from public.organisation_members m where m.organisation_id = p_org
        and m.created_at >= p_from and m.created_at < p_to),
    'top_members', coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'points', x.pts) order by x.pts desc) from (
        select t.user_id, sum(t.points) as pts from public.points_transactions t
        where t.organisation_id = p_org and t.created_at >= p_from and t.created_at < p_to
          and (p_campaign is null or t.campaign_id = p_campaign)
        group by t.user_id having sum(t.points) > 0 order by 2 desc limit 5) x
        join public.profiles p on p.id = x.user_id), '[]'::jsonb),
    'top_campaigns', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'approved', x.n) order by x.n desc) from (
        select s.campaign_id, count(*) as n from public.submissions s
        where s.organisation_id = p_org and s.status = 'approved' and s.submitted_at >= p_from and s.submitted_at < p_to
        group by s.campaign_id order by 2 desc limit 5) x
        join public.campaigns c on c.id = x.campaign_id), '[]'::jsonb)
  );
$$;

create function public.get_period_report(p_org uuid, p_from timestamptz, p_to timestamptz, p_campaign uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.reviewers());
  if p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'Choose a period of up to a year' using errcode = '22023';
  end if;
  return private.period_report(p_org, p_from, p_to, p_campaign);
end;
$$;

-- Weekly digest for the scheduler (service role only): last week's report and who to send it to.
create function public.weekly_digests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_to timestamptz := date_trunc('week', now()); v_from timestamptz := date_trunc('week', now()) - interval '7 days';
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'organisation_id', o.id,
      'report', private.period_report(o.id, v_from, v_to, null),
      'recipients', (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', p.email)), '[]'::jsonb)
        from public.organisation_members m join public.profiles p on p.id = m.user_id
        where m.organisation_id = o.id and m.status = 'active' and m.role in ('owner', 'admin'))))
    from public.organisations o
    where o.status = 'active'
      and exists (select 1 from public.submissions s where s.organisation_id = o.id and s.submitted_at >= v_from)
  ), '[]'::jsonb);
end;
$$;

create function public.notify_weekly_reports()
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.notifications (organisation_id, user_id, title, body, link)
  select m.organisation_id, m.user_id, 'Your weekly report is ready', 'See last week''s engagement, reach and top performers.', '/admin/reports'
  from public.organisation_members m join public.organisations o on o.id = m.organisation_id
  where o.status = 'active' and m.status = 'active' and m.role in ('owner', 'admin')
    and exists (select 1 from public.submissions s where s.organisation_id = o.id and s.submitted_at >= date_trunc('week', now()) - interval '7 days');
  get diagnostics n = row_count;
  return n;
end;
$$;


-- ===========================================================================
-- Privacy: public participants are outsiders, so they don't get the staff roster or colleagues' profiles.
-- (Leaderboards still show names through their own functions.)
-- ===========================================================================
create or replace function private.shares_org_with(target_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.organisation_members mine
    join public.organisation_members theirs on theirs.organisation_id = mine.organisation_id
    where mine.user_id = (select auth.uid())
      and mine.status = 'active'
      and mine.role::text <> 'participant'
      and theirs.user_id = target_user
  );
$$;

drop policy "members read their organisation roster" on public.organisation_members;
create policy "members read their organisation roster" on public.organisation_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_role(organisation_id, array['owner', 'admin', 'marketing_manager', 'reviewer', 'employee']::public.org_role[])
  );

-- ===========================================================================
-- Grants
-- ===========================================================================
revoke execute on all functions in schema public from public, anon;
grant execute on function public.log_ai_text_request(uuid, text) to authenticated;
grant execute on function public.announce_winners(uuid) to authenticated;
grant execute on function public.run_org_jobs(uuid) to authenticated;
grant execute on function public.get_member_achievements(uuid, uuid) to authenticated;
grant execute on function public.create_battle(uuid, text, uuid, uuid, timestamptz, uuid) to authenticated;
grant execute on function public.get_battles(uuid) to authenticated;
grant execute on function public.get_my_balance(uuid) to authenticated;
grant execute on function public.redeem_item(uuid) to authenticated;
grant execute on function public.decide_redemption(uuid, text, text) to authenticated;
grant execute on function public.post_shoutout(uuid, text, uuid) to authenticated;
grant execute on function public.moderate_shoutout(uuid, text) to authenticated;
grant execute on function public.get_wall(uuid, int) to authenticated;
grant execute on function public.get_period_report(uuid, timestamptz, timestamptz, uuid) to authenticated;
revoke execute on function public.run_daily_jobs(), public.weekly_digests(), public.notify_weekly_reports() from authenticated;
grant execute on function public.run_daily_jobs(), public.weekly_digests(), public.notify_weekly_reports() to service_role;
-- Earlier public functions keep their grants; re-grant the anonymous ones the blanket revoke above removed.
grant execute on function public.get_invitation(text) to anon;
grant execute on function public.get_invitation_campaign(text) to anon;
grant execute on function public.get_public_campaign(text) to anon;
