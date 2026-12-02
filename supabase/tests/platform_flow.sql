-- End-to-end checks for Phases 2–7. Runs in a transaction and rolls back.
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/platform_flow.sql
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@acme.test',
   '{"signup_type":"organisation","full_name":"Ada Owner","organisation_name":"Acme"}'),
  ('b0000000-0000-0000-0000-000000000001', 'owner@globex.test',
   '{"signup_type":"organisation","full_name":"Bola Owner","organisation_name":"Globex"}'),
  ('f0000000-0000-0000-0000-000000000001', 'ops@engagecore.test', '{"full_name":"Ops"}');
insert into public.platform_admins values ('f0000000-0000-0000-0000-000000000001');

create temp table ctx (k text primary key, v text);
grant all on ctx to anon, authenticated, service_role;
insert into ctx select 'acme', id::text from public.organisations where name = 'Acme';
insert into ctx select 'globex', id::text from public.organisations where name = 'Globex';

-- Owner invites Michael (employee, Sales) and David (reviewer); invitation by link, no email service.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000001"}';
insert into ctx select 'inv_' || coalesce(split_part(email, '@', 1), 'open'), token from public.create_invitations(
  (select v::uuid from ctx where k = 'acme'),
  '[{"email":"michael@acme.test","full_name":"Michael J","department":"Sales","employee_code":"E001"},
    {"email":"david@acme.test","full_name":"David R","role":"reviewer"},
    {"full_name":"Open link"}]');
reset role;

-- Anonymous visitor can look up an invitation but nothing else.
set local role anon;
do $$ begin
  assert (select valid from public.get_invitation((select v from ctx where k = 'inv_michael'))), 'invite valid';
end $$;
reset role;

-- Wrong email cannot use a named invitation.
do $$ begin
  begin
    insert into auth.users (email, raw_user_meta_data)
    values ('eve@evil.test', jsonb_build_object('signup_type','invitation','full_name','Eve','invite_token',(select v from ctx where k = 'inv_michael')));
    assert false, 'email mismatch must fail';
  exception when invalid_parameter_value then null;
  end;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000002', 'michael@acme.test',
   jsonb_build_object('signup_type','invitation','full_name','Michael J','invite_token',(select v from ctx where k = 'inv_michael'))),
  ('a0000000-0000-0000-0000-000000000003', 'david@acme.test',
   jsonb_build_object('signup_type','invitation','full_name','David R','invite_token',(select v from ctx where k = 'inv_david'))),
  ('a0000000-0000-0000-0000-000000000004', 'zara@acme.test',
   jsonb_build_object('signup_type','invitation','full_name','Zara Open','invite_token',(select v from ctx where k = 'inv_open')));

do $$ declare n int; begin
  select count(*) into n from public.organisation_members where organisation_id = (select v::uuid from ctx where k='acme');
  assert n = 4, 'four Acme members, got ' || n;
  assert (select role from public.organisation_members where user_id = 'a0000000-0000-0000-0000-000000000003') = 'reviewer', 'david reviewer';
  assert (select employee_code from public.organisation_members where user_id = 'a0000000-0000-0000-0000-000000000002') = 'E001', 'employee code';
  assert (select d.name from public.organisation_members m join public.departments d on d.id = m.department_id
          where m.user_id = 'a0000000-0000-0000-0000-000000000002') = 'Sales', 'department created';
  begin
    insert into auth.users (email, raw_user_meta_data) values ('x@acme.test',
      jsonb_build_object('signup_type','invitation','invite_token',(select v from ctx where k = 'inv_open')));
    assert false, 'used invitation cannot be reused';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Michael registers social identities; Zara cannot claim the same username.
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000002"}';
select public.set_social_account((select v::uuid from ctx where k='acme'), 'instagram', '@Michael112');
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000004"}';
do $$ begin
  begin
    perform public.set_social_account((select v::uuid from ctx where k='acme'), 'instagram', 'michael112');
    assert false, 'duplicate identity must fail';
  exception when unique_violation then null;
  end;
end $$;
select public.set_social_account((select v::uuid from ctx where k='acme'), 'instagram', 'zara_z');

-- Employees cannot manage the team or campaigns.
do $$ begin
  begin
    perform public.create_invitations((select v::uuid from ctx where k='acme'), '[{"full_name":"x"}]');
    assert false, 'employee cannot invite';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.campaigns (organisation_id, title) values ((select v::uuid from ctx where k='acme'), 'Nope');
    assert false, 'employee cannot create campaigns';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Owner builds and publishes a campaign.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000001"}';
insert into public.campaigns (organisation_id, title, starts_at, ends_at)
values ((select v::uuid from ctx where k='acme'), 'December Challenge', now() - interval '1 day', now() + interval '10 days');
insert into ctx select 'camp', id::text from public.campaigns where title = 'December Challenge';
insert into public.campaign_posts (organisation_id, campaign_id, platform, url, title)
values ((select v::uuid from ctx where k='acme'), (select v::uuid from ctx where k='camp'), 'instagram', 'https://instagram.com/p/abc', 'Launch post');
insert into public.challenges (organisation_id, campaign_id, post_id, activity, points)
select (select v::uuid from ctx where k='acme'), (select v::uuid from ctx where k='camp'), id, 'comment', 15 from public.campaign_posts;
insert into ctx select 'chal', id::text from public.challenges;

-- Employees can't see drafts.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000002"}';
do $$ begin assert (select count(*) from public.campaigns) = 0, 'draft hidden'; end $$;

set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000001"}';
select public.set_campaign_status((select v::uuid from ctx where k='camp'), 'active');
do $$ begin
  begin
    perform public.set_campaign_status((select v::uuid from ctx where k='camp'), 'draft');
    assert false, 'cannot return to draft';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Michael submits evidence.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000002"}';
do $$ begin
  assert (select count(*) from public.campaigns) = 1, 'active campaign visible';
  assert (select count(*) from public.notifications where title like 'New campaign%') = 1, 'notified';
end $$;
insert into storage.objects (bucket_id, name)
values ('evidence', (select v from ctx where k='acme') || '/a0000000-0000-0000-0000-000000000002/s1.png');
do $$ begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('evidence', (select v from ctx where k='acme') || '/a0000000-0000-0000-0000-000000000004/s1.png');
    assert false, 'cannot upload into another user folder';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into ctx select 'sub1', id::text from public.create_submission(
  (select v::uuid from ctx where k='chal'),
  (select v from ctx where k='acme') || '/a0000000-0000-0000-0000-000000000002/s1.png',
  repeat('a', 64), 'my comment');
do $$ begin
  begin
    perform public.create_submission((select v::uuid from ctx where k='chal'),
      (select v from ctx where k='acme') || '/a0000000-0000-0000-0000-000000000002/s2.png', repeat('b', 64));
    assert false, 'one submission per challenge';
  exception when unique_violation then null;
  end;
end $$;

-- Zara reuses Michael's screenshot: flagged duplicate straight to review.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000004"}';
insert into ctx select 'sub_dup', id::text from public.create_submission(
  (select v::uuid from ctx where k='chal'),
  (select v from ctx where k='acme') || '/a0000000-0000-0000-0000-000000000004/s1.png', repeat('a', 64));
do $$ begin
  assert (select status from public.submissions where id = (select v::uuid from ctx where k='sub_dup')) = 'pending_review', 'dup to review';
  assert (select count(*) from public.submissions) = 1, 'employee sees only own submissions';
  begin
    perform public.apply_ai_result((select v::uuid from ctx where k='sub1'), 'x', true, '{}'::jsonb);
    assert false, 'employees cannot post AI results';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Server (service role) applies the AI result. Username shown is Michael's: AI matched.
set local role service_role;
do $$ begin
  assert public.apply_ai_result((select v::uuid from ctx where k='sub1'), 'test-model', true,
    '{"platform":"instagram","username":"michael112","activity":"comment","action_completed":true,"confidence":95,"inconsistencies":[]}'::jsonb) = 'ai_matched', 'ai matched';
end $$;
set local role authenticated;

-- AI Matched is not Approved: no points yet.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000003"}';
do $$ begin
  assert (select count(*) from public.points_transactions) = 0, 'no points before approval';
  assert (select count(*) from public.submissions) = 2, 'reviewer sees queue';
end $$;
select public.review_submission((select v::uuid from ctx where k='sub1'), 'approved');
select public.review_submission((select v::uuid from ctx where k='sub_dup'), 'rejected', 'Duplicate screenshot');
do $$ begin
  begin
    perform public.review_submission((select v::uuid from ctx where k='sub1'), 'approved');
    assert false, 'cannot approve twice';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Leaderboard comes from the ledger.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000002"}';
do $$ declare r record; begin
  select * into r from public.get_leaderboard((select v::uuid from ctx where k='acme')) limit 1;
  assert r.full_name = 'Michael J' and r.points = 15 and r.rank = 1, 'leaderboard top';
  assert (select total_points from public.get_my_stats((select v::uuid from ctx where k='acme'))) = 15, 'my stats';
  begin
    update public.points_transactions set points = 1000;
    assert false, 'ledger not editable';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Rewards: owner defines first place and announces.
set local request.jwt.claims = '{"sub":"a0000000-0000-0000-0000-000000000001"}';
insert into public.rewards (organisation_id, campaign_id, name, value, position)
values ((select v::uuid from ctx where k='acme'), (select v::uuid from ctx where k='camp'), 'First prize', 50000, 1);
do $$ begin
  assert public.announce_winners((select v::uuid from ctx where k='camp')) = 1, 'one winner';
  assert (select user_id from public.reward_winners) = 'a0000000-0000-0000-0000-000000000002', 'michael wins';
  assert (public.get_org_analytics((select v::uuid from ctx where k='acme')) ->> 'approved')::int = 1, 'analytics';
  begin
    perform public.adjust_points((select v::uuid from ctx where k='acme'), 'a0000000-0000-0000-0000-000000000001', 50, 'self');
    assert false, 'no self adjustment';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.update_member((select id from public.organisation_members where user_id = 'a0000000-0000-0000-0000-000000000001'), 'employee');
    assert false, 'cannot demote self';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Globex owner sees none of Acme's data.
set local request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000001"}';
do $$ begin
  assert (select count(*) from public.campaigns) = 0, 'no foreign campaigns';
  assert (select count(*) from public.submissions) = 0, 'no foreign submissions';
  assert (select count(*) from public.points_transactions) = 0, 'no foreign points';
  assert (select count(*) from public.social_accounts) = 0, 'no foreign identities';
  assert (select count(*) from public.invitations) = 0, 'no foreign invitations';
  assert (select count(*) from public.rewards) = 0, 'no foreign rewards';
  assert (select count(*) from storage.objects) = 0, 'no foreign evidence';
  begin
    perform public.get_leaderboard((select v::uuid from ctx where k='acme'));
    assert false, 'no foreign leaderboard';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_team((select v::uuid from ctx where k='acme'));
    assert false, 'no foreign team';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Platform admin sees aggregates, not evidence.
set local request.jwt.claims = '{"sub":"f0000000-0000-0000-0000-000000000001"}';
do $$ declare r record; begin
  select * into r from public.platform_overview() where name = 'Acme';
  assert r.members = 4 and r.employees = 2 and r.submissions = 2, 'platform overview counts';
  assert (select count(*) from public.submissions) = 0, 'super admin cannot read submissions';
  assert (select count(*) from storage.objects) = 0, 'super admin cannot read evidence';
end $$;
select public.set_organisation_status((select v::uuid from ctx where k='globex'), 'suspended', 'test');

-- Suspended organisation's members lose access.
set local request.jwt.claims = '{"sub":"b0000000-0000-0000-0000-000000000001"}';
do $$ begin
  assert not private.is_org_member((select v::uuid from ctx where k='globex')), 'suspended blocks access';
end $$;

reset role;
\echo 'platform_flow: all checks passed'
rollback;
