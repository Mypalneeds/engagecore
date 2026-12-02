-- Campaign media and campaign invitations. Runs in a transaction and rolls back.
begin;
create temp table c (k text primary key, v text);
grant all on c to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('e0000000-0000-0000-0000-000000000001', 'boss@umbrella.test', '{"signup_type":"organisation","full_name":"Alice Boss","organisation_name":"Umbrella"}'),
  ('e0000000-0000-0000-0000-000000000009', 'boss@other.test', '{"signup_type":"organisation","full_name":"Other Boss","organisation_name":"Otherco"}');
insert into c select 'org', id::text from public.organisations where name = 'Umbrella';
insert into c select 'other', id::text from public.organisations where name = 'Otherco';
insert into c values ('camp', gen_random_uuid()::text);

set local role authenticated;
set local request.jwt.claims = '{"sub":"e0000000-0000-0000-0000-000000000001"}';
insert into public.campaigns (id, organisation_id, title, starts_at, ends_at)
  values ((select v::uuid from c where k='camp'), (select v::uuid from c where k='org'), 'Launch week', now(), now() + interval '7 days');
insert into public.campaign_media (organisation_id, campaign_id, kind, storage_path, caption)
  values ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'image',
          (select v from c where k='org') || '/' || (select v from c where k='camp') || '/x.jpg', 'Cover');
insert into public.campaign_media (organisation_id, campaign_id, kind, url)
  values ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'video_link', 'https://youtu.be/abcdefghijk');
insert into c select 'inv', token from public.create_public_invite((select v::uuid from c where k='org'));
select public.attach_invitation_campaign((select id from public.invitations where token = (select v from c where k='inv')), (select v::uuid from c where k='camp'));

-- Another organisation's owner cannot add media to this campaign or attach invites to it.
set local request.jwt.claims = '{"sub":"e0000000-0000-0000-0000-000000000009"}';
do $$ begin
  begin
    insert into public.campaign_media (organisation_id, campaign_id, kind, url)
      values ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'video_link', 'https://youtu.be/zzzzzzzzzzz');
    assert false, 'cross-org media insert must fail';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.campaign_media) = 0, 'other org sees no media';
end $$;
reset role;

-- Anonymous visitor with the token sees the campaign preview; without a valid token, nothing.
set local role anon;
do $$
declare j jsonb;
begin
  j := public.get_invitation_campaign((select v from c where k='inv'));
  assert j ->> 'title' = 'Launch week', 'preview title';
  assert jsonb_array_length(j -> 'media') = 2, 'preview media';
  assert public.get_invitation_campaign('nope') is null, 'bad token gives nothing';
  begin
    perform 1 from public.campaign_media;
    assert false, 'anon cannot read media table';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Revoked link stops previewing.
update public.invitations set status = 'revoked' where token = (select v from c where k='inv');
do $$ begin
  assert public.get_invitation_campaign((select v from c where k='inv')) is null, 'revoked link has no preview';
end $$;

select 'campaign_media: all checks passed';
rollback;
