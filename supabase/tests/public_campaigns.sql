-- Public campaigns and participants. Runs in a transaction and rolls back.
begin;
create temp table c (k text primary key, v text);
grant all on c to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1000000-0000-0000-0000-000000000001', 'boss@pied.test', '{"signup_type":"organisation","full_name":"Richard Boss","organisation_name":"Pied Piper"}'),
  ('a1000000-0000-0000-0000-000000000002', 'fan@gmail.test', '{"full_name":"Fan Person"}');
insert into c select 'org', id::text from public.organisations where name = 'Pied Piper';
insert into c values ('pub', gen_random_uuid()::text), ('int', gen_random_uuid()::text), ('ppost', gen_random_uuid()::text), ('ipost', gen_random_uuid()::text);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001"}';
insert into public.campaigns (id, organisation_id, title, starts_at, ends_at) values
  ((select v::uuid from c where k='pub'), (select v::uuid from c where k='org'), 'Fan Week', now() - interval '1 day', now() + interval '7 days'),
  ((select v::uuid from c where k='int'), (select v::uuid from c where k='org'), 'Staff Only', now() - interval '1 day', now() + interval '7 days');
insert into public.campaign_posts (id, organisation_id, campaign_id, platform, url) values
  ((select v::uuid from c where k='ppost'), (select v::uuid from c where k='org'), (select v::uuid from c where k='pub'), 'tiktok', 'https://tiktok.com/@x/video/1'),
  ((select v::uuid from c where k='ipost'), (select v::uuid from c where k='org'), (select v::uuid from c where k='int'), 'tiktok', 'https://tiktok.com/@x/video/2');
insert into public.challenges (organisation_id, campaign_id, post_id, activity, points)
  select organisation_id, campaign_id, id, 'like', 5 from public.campaign_posts;
select public.set_campaign_status((select v::uuid from c where k='pub'), 'active');
select public.set_campaign_status((select v::uuid from c where k='int'), 'active');
insert into c select 'slug', public.set_campaign_public((select v::uuid from c where k='pub'), true);
do $$ begin
  begin
    update public.campaigns set department_ids = array[gen_random_uuid()] where id = (select v::uuid from c where k='pub');
    assert false, 'public campaigns cannot be department-limited';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- Anonymous visitors see the public campaign page, but not the internal one.
set local role anon;
do $$ begin
  assert public.get_public_campaign((select v from c where k='slug')) ->> 'title' = 'Fan Week', 'public page visible';
  assert public.get_public_campaign('staff-only') is null, 'unknown slug gives nothing';
end $$;
reset role;

-- A member of the public joins and only sees the public campaign.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000002"}';
do $$ begin
  assert public.join_public_campaign((select v from c where k='slug')) = (select v::uuid from c where k='pub'), 'join returns campaign';
  assert public.join_public_campaign((select v from c where k='slug')) = (select v::uuid from c where k='pub'), 'joining twice is fine';
  assert (select role::text from public.organisation_members where user_id = auth.uid()) = 'participant', 'joined as participant';
  assert (select count(*) from public.campaigns) = 1, 'participant sees only the public campaign';
  assert (select title from public.campaigns) = 'Fan Week', 'the right one';
  assert (select count(*) from public.notifications where title like 'New campaign%') = 0, 'no staff campaign notifications';
  assert ((public.record_post_click((select v::uuid from c where k='ppost'))) ->> 'points')::int = 5, 'participant earns click points';
  begin
    perform public.record_post_click((select v::uuid from c where k='ipost'));
    assert false, 'cannot open internal posts';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.get_team((select v::uuid from c where k='org'));
    assert false, 'participant cannot see the team';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Inviting someone as a participant is not allowed.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000001"}';
do $$ begin
  begin
    perform public.create_invitations((select v::uuid from c where k='org'), '[{"email":"x@y.test","role":"participant"}]');
    assert false, 'no participant invites';
  exception when invalid_parameter_value then null;
  end;
end $$;
-- Closing the campaign to the public hides it from participants.
select public.set_campaign_public((select v::uuid from c where k='pub'), false);
set local request.jwt.claims = '{"sub":"a1000000-0000-0000-0000-000000000002"}';
do $$ begin
  assert (select count(*) from public.campaigns) = 0, 'private again: participant sees nothing';
end $$;
reset role;

select 'public_campaigns: all checks passed';
rollback;
