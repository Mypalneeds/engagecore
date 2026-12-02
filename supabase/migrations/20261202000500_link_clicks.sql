-- Post link click tracking. Employees open posts through EngageCore, which records every click
-- and awards points for the first click on each post (organisation setting, default 5).
-- Run after 20261202000400_campaign_media_invites.sql.

alter type public.points_kind add value if not exists 'click';

alter table public.organisations
  add column click_points int not null default 5 check (click_points between 0 and 100);
grant update (click_points) on public.organisations to authenticated;

create table public.post_clicks (
  id bigint generated always as identity primary key,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  post_id uuid not null references public.campaign_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  awarded boolean not null default false,
  clicked_at timestamptz not null default now()
);
create index post_clicks_campaign_idx on public.post_clicks (campaign_id, post_id);
create index post_clicks_user_idx on public.post_clicks (user_id, post_id);
-- At most one point award per person per post.
create unique index post_clicks_one_award on public.post_clicks (post_id, user_id) where awarded;

alter table public.post_clicks enable row level security;
revoke all on public.post_clicks from anon;
revoke insert, update, delete on public.post_clicks from authenticated;
create policy "read own or reviewable clicks" on public.post_clicks for select to authenticated
  using (user_id = auth.uid() or private.has_org_role(organisation_id, private.reviewers()));

-- Records a click and returns the post URL to redirect to. Points are awarded once per post,
-- only to employees, only while the campaign is live.
create function public.record_post_click(p_post uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_post public.campaign_posts;
  v_c public.campaigns;
  v_role public.org_role;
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
  select role into v_role from public.organisation_members
    where organisation_id = v_c.organisation_id and user_id = auth.uid() and status = 'active';
  select click_points into v_points from public.organisations where id = v_c.organisation_id;

  v_award := v_role = 'employee' and v_points > 0 and v_c.status = 'active'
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
revoke all on function public.record_post_click(uuid) from public, anon;
grant execute on function public.record_post_click(uuid) to authenticated;

-- Clicks per post for a campaign (or the whole organisation), for reviewers and above.
create function public.get_click_stats(p_org uuid, p_campaign uuid default null)
returns table (post_id uuid, campaign_id uuid, platform public.social_platform, title text, url text, clicks bigint, clickers bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role(p_org, private.reviewers());
  return query
  select p.id, p.campaign_id, p.platform, p.title, p.url,
    count(k.id), count(distinct k.user_id)
  from public.campaign_posts p
  left join public.post_clicks k on k.post_id = p.id
  where p.organisation_id = p_org and (p_campaign is null or p.campaign_id = p_campaign)
  group by p.id
  order by 6 desc, p.created_at;
end;
$$;
revoke all on function public.get_click_stats(uuid, uuid) from public, anon;
grant execute on function public.get_click_stats(uuid, uuid) to authenticated;
