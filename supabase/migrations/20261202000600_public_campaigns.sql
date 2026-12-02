-- Public campaigns: an organisation can open a campaign to anyone (customers, fans, ambassadors).
-- People join from a public campaign page and become "participant" members, who only ever see
-- the organisation's public campaigns. Run after 20261202000500_link_clicks.sql.
-- Note: the new role value is compared as text below so this file can run in one transaction.

alter type public.org_role add value if not exists 'participant';

alter table public.campaigns
  add column is_public boolean not null default false,
  add column public_slug text unique check (public_slug is null or public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Visibility: staff as before; participants only see public campaigns.
create or replace function private.can_see_campaign(p_campaign uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.campaigns c
    join public.organisation_members m on m.organisation_id = c.organisation_id
    join public.organisations o on o.id = c.organisation_id
    where c.id = p_campaign
      and m.user_id = auth.uid() and m.status = 'active' and o.status = 'active'
      and (
        m.role::text in ('owner', 'admin', 'marketing_manager', 'reviewer')
        or (
          c.status in ('active', 'paused', 'completed')
          and (m.role::text <> 'participant' or c.is_public)
          and (cardinality(c.department_ids) = 0 or m.department_id = any (c.department_ids))
        )
      )
  );
$$;

-- Participants can only submit to public campaigns (defence in depth beside can_see_campaign).
create function private.check_submission_audience()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.organisation_members m
    where m.organisation_id = new.organisation_id and m.user_id = new.user_id and m.role::text = 'participant'
  ) and not exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.is_public) then
    raise exception 'This campaign is only open to staff' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger submissions_check_audience before insert on public.submissions
  for each row execute function private.check_submission_audience();

-- Invitations are for staff; participants join through public campaign pages.
create or replace function private.check_invitation_role()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.role::text = 'participant' then
    raise exception 'Public participants join from a public campaign page, not an invitation' using errcode = '22023';
  end if;
  if new.is_public and new.role <> 'employee' then
    raise exception 'Public invite links can only add employees' using errcode = '22023';
  end if;
  if not new.is_public and new.role <> 'employee' and new.email is null then
    raise exception 'Add the person''s email to invite them as % (admin and manager invites are locked to one email)',
      replace(new.role::text, '_', ' ') using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Publishing notifies only people who can see the campaign (participants only hear about public ones).
create or replace function public.set_campaign_status(p_campaign uuid, p_status public.campaign_status)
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
      and (m.role::text <> 'participant' or c.is_public)
      and (cardinality(c.department_ids) = 0 or m.department_id = any (c.department_ids));
  end if;
end;
$$;

-- Open or close a campaign to the public. Public campaigns can't be limited to departments.
create function public.set_campaign_public(p_campaign uuid, p_public boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.campaigns;
  v_slug text;
begin
  select * into c from public.campaigns where id = p_campaign for update;
  if c.id is null then raise exception 'Campaign not found' using errcode = '22023'; end if;
  perform private.require_role(c.organisation_id, private.campaigners());
  if c.status in ('completed', 'cancelled') then
    raise exception 'This campaign is closed and read-only' using errcode = '22023';
  end if;
  if p_public and cardinality(c.department_ids) > 0 then
    raise exception 'Remove the department limit before opening this campaign to the public' using errcode = '22023';
  end if;
  v_slug := coalesce(c.public_slug,
    left(private.slugify(c.title), 48) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  update public.campaigns set is_public = p_public, public_slug = v_slug where id = p_campaign;
  perform private.audit(c.organisation_id, case when p_public then 'campaign.made_public' else 'campaign.made_private' end,
    'campaign', p_campaign::text);
  return v_slug;
end;
$$;

-- Keep department limits off public campaigns when the campaign is edited later.
create function private.check_public_campaign()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_public and cardinality(new.department_ids) > 0 then
    raise exception 'Public campaigns are open to everyone, so they can''t be limited to departments' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger campaigns_check_public before insert or update on public.campaigns
  for each row execute function private.check_public_campaign();

-- Public campaign page data (no people, no submissions). Available to anyone with the link.
create function public.get_public_campaign(p_slug text)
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

-- Join a public campaign's organisation as a participant (existing members keep their role).
create function public.join_public_campaign(p_slug text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.campaigns;
  v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from public.campaigns where public_slug = p_slug and is_public;
  if c.id is null or c.status <> 'active' or now() > c.ends_at then
    raise exception 'This campaign is not open for new participants' using errcode = '22023';
  end if;
  if not exists (select 1 from public.organisations where id = c.organisation_id and status = 'active') then
    raise exception 'This campaign is not open for new participants' using errcode = '22023';
  end if;
  if exists (select 1 from public.organisation_members where organisation_id = c.organisation_id and user_id = auth.uid()) then
    return c.id;
  end if;
  insert into public.organisation_members (organisation_id, user_id, role)
  values (c.organisation_id, auth.uid(), 'participant'::text::public.org_role);
  insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id)
  values (c.organisation_id, auth.uid(), 'campaign.public_joined', 'campaign', c.id::text);
  select nullif(full_name, '') into v_name from public.profiles where id = auth.uid();
  perform private.notify_roles(c.organisation_id, private.campaigners(), 'New public participant',
    coalesce(v_name, 'Someone') || ' joined ' || c.title || ' from its public page.', '/admin/campaigns/' || c.id);
  return c.id;
end;
$$;

revoke all on function public.set_campaign_public(uuid, boolean) from public, anon;
grant execute on function public.set_campaign_public(uuid, boolean) to authenticated;
revoke all on function public.get_public_campaign(text) from public;
grant execute on function public.get_public_campaign(text) to anon, authenticated;
revoke all on function public.join_public_campaign(text) from public, anon;
grant execute on function public.join_public_campaign(text) to authenticated;

-- Participants earn click points too.
create or replace function public.record_post_click(p_post uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_post public.campaign_posts;
  v_c public.campaigns;
  v_role text;
  v_points int;
  v_award boolean := false;
  v_id bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_post from public.campaign_posts where id = p_post;
  if v_post.id is null or not private.can_see_campaign(v_post.campaign_id) then
    raise exception 'Post not found' using errcode = '22023';
  end if;
  select * into v_c from public.campaigns where id = v_post.campaign_id;
  select role::text into v_role from public.organisation_members
    where organisation_id = v_c.organisation_id and user_id = auth.uid() and status = 'active';
  select click_points into v_points from public.organisations where id = v_c.organisation_id;

  v_award := v_role in ('employee', 'participant') and v_points > 0 and v_c.status = 'active'
    and now() between v_c.starts_at and v_c.ends_at;

  if v_award then
    insert into public.post_clicks (organisation_id, campaign_id, post_id, user_id, awarded)
    values (v_c.organisation_id, v_c.id, v_post.id, auth.uid(), true)
    on conflict (post_id, user_id) where awarded do nothing
    returning id into v_id;
    if v_id is not null then
      insert into public.points_transactions (organisation_id, user_id, campaign_id, kind, points, reason)
      values (v_c.organisation_id, auth.uid(), v_c.id, 'click', v_points,
        left('Opened ' || initcap(v_post.platform::text) || ' post' || coalesce(': ' || v_post.title, ''), 300));
      return jsonb_build_object('url', v_post.url, 'points', v_points);
    end if;
  end if;

  insert into public.post_clicks (organisation_id, campaign_id, post_id, user_id, awarded)
  values (v_c.organisation_id, v_c.id, v_post.id, auth.uid(), false);
  return jsonb_build_object('url', v_post.url, 'points', 0);
end;
$$;

-- Platform overview: count public participants separately from staff.
create or replace function public.platform_overview()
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
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active' and m.role::text <> 'participant'),
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active' and m.role::text = 'employee'),
    (select count(*) from public.organisation_members m where m.organisation_id = o.id and m.status = 'active' and m.role::text not in ('employee', 'participant')),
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
