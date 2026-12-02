-- Engagement features: captions, auto-close, reminders, achievements, battles, store, wall, reports.
-- Runs in a transaction and rolls back.
begin;
create temp table c (k text primary key, v text);
grant all on c to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('b1000000-0000-0000-0000-000000000001', 'boss@hooli.test', '{"signup_type":"organisation","full_name":"Gavin Boss","organisation_name":"Hooli"}'),
  ('b1000000-0000-0000-0000-000000000002', 'emp@hooli.test', '{"full_name":"Erlich Emp"}'),
  ('b1000000-0000-0000-0000-000000000003', 'fan@outside.test', '{"full_name":"Outside Fan"}');
insert into c select 'org', id::text from public.organisations where name = 'Hooli';
insert into c values ('camp', gen_random_uuid()::text), ('post', gen_random_uuid()::text), ('ch', gen_random_uuid()::text),
  ('da', gen_random_uuid()::text), ('db', gen_random_uuid()::text);
insert into public.departments (id, organisation_id, name) values
  ((select v::uuid from c where k='da'), (select v::uuid from c where k='org'), 'Sales'),
  ((select v::uuid from c where k='db'), (select v::uuid from c where k='org'), 'Engineering');
insert into public.organisation_members (organisation_id, user_id, role, department_id) values
  ((select v::uuid from c where k='org'), 'b1000000-0000-0000-0000-000000000002', 'employee', (select v::uuid from c where k='da')),
  ((select v::uuid from c where k='org'), 'b1000000-0000-0000-0000-000000000003', 'participant', null);

-- Campaign with a post, challenge, caption and a reward.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
insert into public.campaigns (id, organisation_id, title, starts_at, ends_at, challenge_plan) values
  ((select v::uuid from c where k='camp'), (select v::uuid from c where k='org'), 'Launch Week', now() - interval '5 days', now() + interval '7 days',
   '[{"activity":"like","points":5}]');
insert into public.campaign_posts (id, organisation_id, campaign_id, platform, url) values
  ((select v::uuid from c where k='post'), (select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'linkedin', 'https://linkedin.com/posts/1');
insert into public.challenges (id, organisation_id, campaign_id, post_id, activity, points) values
  ((select v::uuid from c where k='ch'), (select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), (select v::uuid from c where k='post'), 'share', 20);
insert into public.campaign_captions (organisation_id, campaign_id, platform, body, hashtags) values
  ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'linkedin', 'Proud of what we built this year!', '#Hooli');
insert into public.rewards (organisation_id, campaign_id, name, position) values
  ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'First prize', 1);
select public.set_campaign_status((select v::uuid from c where k='camp'), 'active');
reset role;
update public.campaigns set published_at = now() - interval '4 days' where id = (select v::uuid from c where k='camp');

-- Employee reads captions but can't write them.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ begin
  assert (select count(*) from public.campaign_captions) = 1, 'employee sees captions of visible campaigns';
  begin
    insert into public.campaign_captions (organisation_id, campaign_id, body)
    values ((select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), 'sneaky');
    assert false, 'employees cannot add captions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.run_daily_jobs();
    assert false, 'daily jobs are service-role only';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Public participants don't see staff-only captions.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000003"}';
do $$ begin
  assert (select count(*) from public.campaign_captions) = 0, 'participant sees no internal captions';
  assert (select count(*) from public.organisation_members) = 1, 'participant sees only their own membership';
  assert (select count(*) from public.profiles) = 1, 'participant sees only their own profile';
end $$;
reset role;

-- Reminders: the employee hasn't joined yet, so gets exactly one "not started" reminder.
set local role service_role;
do $$ declare r jsonb; begin
  r := public.run_daily_jobs();
  assert (r ->> 'reminders')::int >= 1, 'reminder sent';
  r := public.run_daily_jobs();
  assert (r ->> 'reminders')::int = 0, 'reminders are sent once';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.notifications where user_id = 'b1000000-0000-0000-0000-000000000002' and title like 'You haven''t joined%') = 1, 'one not-started reminder';
end $$;

-- Approved work and points (inserted directly, as the AI/review flow would).
insert into public.submissions (organisation_id, campaign_id, challenge_id, user_id, platform, activity, screenshot_path, image_hash, status, submitted_at)
select (select v::uuid from c where k='org'), (select v::uuid from c where k='camp'), (select v::uuid from c where k='ch'),
  'b1000000-0000-0000-0000-000000000002', 'linkedin', 'share', 'x/' || g, lpad(to_hex(g), 64, '0'), 'approved', now() - (g || ' weeks')::interval
from generate_series(0, 2) g;
insert into public.points_transactions (organisation_id, user_id, campaign_id, kind, points)
values ((select v::uuid from c where k='org'), 'b1000000-0000-0000-0000-000000000002', (select v::uuid from c where k='camp'), 'adjustment', 100);

set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ declare a jsonb; b jsonb; begin
  a := public.get_member_achievements((select v::uuid from c where k='org'));
  assert (a ->> 'current_streak')::int = 3, 'three-week streak: ' || a::text;
  assert (a ->> 'approved')::int = 3, 'approved count';
  assert (a ->> 'month_rank')::int = 1, 'top of the month';
  b := public.get_my_balance((select v::uuid from c where k='org'));
  assert (b ->> 'balance')::int = 100, 'balance starts at earned points';
end $$;
reset role;

-- Points store.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
insert into c values ('cheap', gen_random_uuid()::text), ('dear', gen_random_uuid()::text);
insert into public.store_items (id, organisation_id, name, cost, stock) values
  ((select v::uuid from c where k='cheap'), (select v::uuid from c where k='org'), 'Hoodie', 60, 1),
  ((select v::uuid from c where k='dear'), (select v::uuid from c where k='org'), 'Day off', 500, null);
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ begin
  begin
    perform public.redeem_item((select v::uuid from c where k='dear'));
    assert false, 'cannot overspend';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.store_items (organisation_id, name, cost) values ((select v::uuid from c where k='org'), 'Free stuff', 1);
    assert false, 'employees cannot add store items';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into c select 'red', public.redeem_item((select v::uuid from c where k='cheap'))::text;
do $$ begin
  assert (public.get_my_balance((select v::uuid from c where k='org')) ->> 'balance')::int = 40, 'balance after redeeming';
  assert (select l.points from public.get_leaderboard((select v::uuid from c where k='org')) l
          where l.user_id = 'b1000000-0000-0000-0000-000000000002') = 100, 'spending does not lower leaderboard points';
  begin
    perform public.redeem_item((select v::uuid from c where k='cheap'));
    assert false, 'out of stock';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
select public.decide_redemption((select v::uuid from c where k='red'), 'rejected', 'Out of sizes');
reset role;
do $$ begin
  assert (select stock from public.store_items where id = (select v::uuid from c where k='cheap')) = 1, 'stock restored on reject';
end $$;

-- Department battle.
-- Points from before the battle don't count (same-transaction timestamps are equal, so backdate them).
update public.points_transactions set created_at = now() - interval '1 day' where points = 100;
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
select public.create_battle((select v::uuid from c where k='org'), 'Sales vs Eng', (select v::uuid from c where k='da'), (select v::uuid from c where k='db'), now() + interval '7 days');
reset role;
-- Points earned after the battle started count for the employee's department.
insert into public.points_transactions (organisation_id, user_id, campaign_id, kind, points)
values ((select v::uuid from c where k='org'), 'b1000000-0000-0000-0000-000000000002', (select v::uuid from c where k='camp'), 'adjustment', 30);
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ declare r record; begin
  select * into r from public.get_battles((select v::uuid from c where k='org'));
  assert r.a_name = 'Sales' and r.b_name = 'Engineering', 'battle sides';
  assert r.a_points = 30 and r.b_points = 0, 'battle scores: ' || r.a_points || '/' || r.b_points;
end $$;

-- Shout-out wall: staff post and read; participants can't.
select public.post_shoutout((select v::uuid from c where k='org'), 'Great work on the launch, Gavin!', 'b1000000-0000-0000-0000-000000000001');
do $$ declare w jsonb; begin
  w := public.get_wall((select v::uuid from c where k='org'));
  assert exists (select 1 from jsonb_array_elements(w) e where e ->> 'kind' = 'shoutout'), 'shoutout on wall';
  assert exists (select 1 from jsonb_array_elements(w) e where e ->> 'kind' = 'launch'), 'launch on wall';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000003"}';
do $$ begin
  begin
    perform public.get_wall((select v::uuid from c where k='org'));
    assert false, 'participants cannot read the wall';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Reports: reviewers+ only.
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
do $$ declare r jsonb; begin
  r := public.get_period_report((select v::uuid from c where k='org'), now() - interval '30 days', now() + interval '1 day');
  assert (r ->> 'approved')::int = 3, 'report approved: ' || r::text;
  assert (r -> 'activities' ->> 'share')::int = 3, 'report activities';
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ begin
  begin
    perform public.get_period_report((select v::uuid from c where k='org'), now() - interval '30 days', now());
    assert false, 'employees cannot read reports';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Auto-close: once the end date passes, the campaign completes and the winner is announced.
update public.campaigns set starts_at = now() - interval '10 days', ends_at = now() - interval '1 hour'
where id = (select v::uuid from c where k='camp');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001"}';
do $$ declare n int; begin
  select count(*) into n from public.run_org_jobs((select v::uuid from c where k='org'));
  assert n = 1, 'one campaign closed';
end $$;
reset role;
do $$ begin
  assert (select status from public.campaigns where id = (select v::uuid from c where k='camp')) = 'completed', 'campaign completed';
  assert (select user_id from public.reward_winners where campaign_id = (select v::uuid from c where k='camp')) = 'b1000000-0000-0000-0000-000000000002', 'winner announced';
end $$;

-- Integrations are readable by managers only.
insert into public.org_integrations (organisation_id, slack_webhook_url) values ((select v::uuid from c where k='org'), 'https://hooks.slack.com/services/T/B/x');
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002"}';
do $$ begin
  assert (select count(*) from public.org_integrations) = 0, 'employees cannot read webhooks';
end $$;
reset role;

select 'engagement_features: all checks passed';
rollback;
