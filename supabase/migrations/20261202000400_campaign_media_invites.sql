-- Campaign media (featured images, videos, video links) and campaign invitations with a public preview.
-- Run after 20261202000300_invite_links.sql.

-- ===========================================================================
-- Campaign media
-- ===========================================================================
-- Public bucket: campaign media is marketing content meant for social media, and it must show on the
-- invite preview before someone has an account. Paths use random ids, and only campaign managers can upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-media', 'campaign-media', true, 52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "campaigners upload campaign media" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campaign-media'
    and private.has_org_role(((storage.foldername(name))[1])::uuid, private.campaigners())
  );
create policy "campaigners delete campaign media" on storage.objects for delete to authenticated
  using (
    bucket_id = 'campaign-media'
    and private.has_org_role(((storage.foldername(name))[1])::uuid, private.campaigners())
  );

create table public.campaign_media (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'video_link')),
  storage_path text,
  url text check (url is null or url ~* '^https://'),
  caption text check (caption is null or char_length(caption) <= 200),
  position int not null default 0,
  created_at timestamptz not null default now(),
  check ((kind = 'video_link') = (url is not null) and (kind <> 'video_link') = (storage_path is not null))
);
create index campaign_media_campaign_idx on public.campaign_media (campaign_id, position);
alter table public.campaign_media enable row level security;
revoke all on public.campaign_media from anon;

create policy "read media of visible campaigns" on public.campaign_media for select to authenticated
  using (private.can_see_campaign(campaign_id));
create policy "campaigners add media" on public.campaign_media for insert to authenticated
  with check (
    private.campaign_editable(campaign_id)
    and organisation_id = (select organisation_id from public.campaigns where id = campaign_id)
    and (storage_path is null or (storage.foldername(storage_path))[1] = organisation_id::text)
  );
create policy "campaigners update media" on public.campaign_media for update to authenticated
  using (private.campaign_editable(campaign_id)) with check (private.campaign_editable(campaign_id));
create policy "campaigners delete media" on public.campaign_media for delete to authenticated
  using (private.campaign_editable(campaign_id));
revoke update on public.campaign_media from authenticated;
grant update (caption, position) on public.campaign_media to authenticated;

-- ===========================================================================
-- Invite someone to a specific campaign
-- ===========================================================================
alter table public.invitations add column campaign_id uuid references public.campaigns (id) on delete set null;

create function public.attach_invitation_campaign(p_invitation uuid, p_campaign uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_c public.campaigns;
begin
  select * into v_inv from public.invitations where id = p_invitation;
  if v_inv.id is null then raise exception 'Invitation not found' using errcode = '22023'; end if;
  perform private.require_role(v_inv.organisation_id, private.managers());
  select * into v_c from public.campaigns where id = p_campaign and organisation_id = v_inv.organisation_id;
  if v_c.id is null or v_c.status in ('completed', 'cancelled') then
    raise exception 'Choose a campaign that is still running or being prepared' using errcode = '22023';
  end if;
  if cardinality(v_c.department_ids) > 0
     and (v_inv.department_id is null or not (v_inv.department_id = any (v_c.department_ids))) then
    raise exception 'That campaign is limited to certain departments. Pick one of them for this invite.' using errcode = '22023';
  end if;
  update public.invitations set campaign_id = p_campaign where id = p_invitation;
end;
$$;

-- Everything the join page needs to preview the campaign. Only works with a valid invitation token,
-- and returns campaign content only (no people, no submissions).
create function public.get_invitation_campaign(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'description', c.description,
    'rules', c.rules,
    'campaign_type', c.campaign_type,
    'status', c.status,
    'starts_at', c.starts_at,
    'ends_at', c.ends_at,
    'organisation_name', o.name,
    'currency', o.reward_currency,
    'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'storage_path', m.storage_path, 'url', m.url, 'caption', m.caption)
                        order by m.position, m.created_at) from public.campaign_media m where m.campaign_id = c.id), '[]'::jsonb),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('platform', p.platform, 'activity', ch.activity, 'points', ch.points)
                        order by ch.points desc) from public.challenges ch join public.campaign_posts p on p.id = ch.post_id
                        where ch.campaign_id = c.id), '[]'::jsonb),
    'rewards', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'position', r.position, 'value', r.value, 'currency', r.currency, 'reward_type', r.reward_type)
                        order by r.position) from public.rewards r where r.campaign_id = c.id), '[]'::jsonb)
  )
  from public.invitations i
  join public.campaigns c on c.id = i.campaign_id
  join public.organisations o on o.id = i.organisation_id
  where i.token = p_token
    and i.status = 'pending' and i.expires_at > now()
    and (i.max_uses is null or i.uses < i.max_uses)
    and o.status = 'active' and c.status not in ('cancelled');
$$;
revoke all on function public.attach_invitation_campaign(uuid, uuid) from public, anon;
grant execute on function public.attach_invitation_campaign(uuid, uuid) to authenticated;
revoke all on function public.get_invitation_campaign(text) from public;
grant execute on function public.get_invitation_campaign(text) to anon, authenticated;
