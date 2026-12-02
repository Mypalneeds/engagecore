-- Link click tracking and click points. Runs in a transaction and rolls back.
begin;
create temp table c (k text primary key, v text);
grant all on c to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('f0000000-0000-0000-0000-000000000001', 'boss@hooli.test', '{"signup_type":"organisation","full_name":"Gavin Boss","organisation_name":"Hooli"}');
insert into c select 'org', id::text from public.organisations where name = 'Hooli';
insert into c values ('camp', gen_random_uuid()::text), ('post', gen_random_uuid()::text);

set local role authenticated;
set local request.jwt.claims = '{"sub":"f0000000-0000-0000-0000-000000000001"}';
insert into public.campaigns (id, organisation_id, title, starts_at, ends_at)
  values ((select v::uuid from c where k='camp'), (select v::uuid from c where k='org'), 'Clicks', now() - interval '1 day', now() + interval '7 days');
insert into public.campaign_posts (id, organisation_id, campaign_id, platform, url, title)
  values ((select v::uuid from c where k='post'), (select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'instagram', 'https://instagram.com/p/abc', 'Launch');
insert into public.challenges (organisation_id, campaign_id, post_id, activity, points)
  values ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), (select v::uuid from c where k='post'), 'like', 5);
insert into c select 'inv', token from public.create_public_invite((select v::uuid from c where k='org'));
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('f0000000-0000-0000-0000-000000000002', 'dinesh@hooli.test', jsonb_build_object('signup_type','invitation','full_name','Dinesh','invite_token',(select v from c where k='inv')));

set local role authenticated;
set local request.jwt.claims = '{"sub":"f0000000-0000-0000-0000-000000000001"}';
select public.set_campaign_status((select v::uuid from c where k='camp'), 'active');
set local request.jwt.claims = '{"sub":"f0000000-0000-0000-0000-000000000002"}';
do $$
declare r jsonb;
begin
  r := public.record_post_click((select v::uuid from c where k='post'));
  assert r ->> 'url' = 'https://instagram.com/p/abc', 'returns url';
  assert (r ->> 'points')::int = 5, 'first click earns 5';
  r := public.record_post_click((select v::uuid from c where k='post'));
  assert (r ->> 'points')::int = 0, 'second click earns nothing';
  assert (select sum(points) from public.points_transactions where user_id = auth.uid()) = 5, 'only 5 points total';
  assert (select count(*) from public.post_clicks) = 2, 'employee sees own two clicks';
  begin
    insert into public.post_clicks (organisation_id, campaign_id, post_id, user_id) values
      ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), (select v::uuid from c where k='post'), auth.uid());
    assert false, 'clients cannot write clicks';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_click_stats((select v::uuid from c where k='org'));
    assert false, 'employees cannot read click stats';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Owner clicks don't earn points, stats show 3 clicks from 2 people.
set local request.jwt.claims = '{"sub":"f0000000-0000-0000-0000-000000000001"}';
do $$
declare r jsonb;
begin
  r := public.record_post_click((select v::uuid from c where k='post'));
  assert (r ->> 'points')::int = 0, 'admins earn no click points';
  assert (select clicks from public.get_click_stats((select v::uuid from c where k='org'))) = 3, 'three clicks';
  assert (select clickers from public.get_click_stats((select v::uuid from c where k='org'))) = 2, 'two people';
  assert (select points from public.get_leaderboard((select v::uuid from c where k='org')) where full_name = 'Dinesh') = 5, 'leaderboard counts click points';
end $$;
reset role;

select 'link_clicks: all checks passed';
rollback;
