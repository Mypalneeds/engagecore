-- Phase 1 isolation checks. Runs in a transaction and rolls back.
-- Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/foundation_rls.sql
begin;

-- Two organisations registered through the real sign-up trigger, plus an outsider.
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ada@acme.test',
   '{"signup_type":"organisation","full_name":"Ada Owner","organisation_name":"Acme Foods","industry":"Retail","company_size":"11-50"}'),
  ('22222222-2222-2222-2222-222222222222', 'bola@globex.test',
   '{"signup_type":"organisation","full_name":"Bola Owner","organisation_name":"Globex Ltd","company_size":"not-a-size"}'),
  ('33333333-3333-3333-3333-333333333333', 'sam@nowhere.test', '{"full_name":"Sam Solo"}'),
  ('44444444-4444-4444-4444-444444444444', 'ops@engagecore.test', '{"full_name":"Platform Ops"}');

insert into public.platform_admins (user_id) values ('44444444-4444-4444-4444-444444444444');

do $$
declare n int;
begin
  select count(*) into n from public.organisations; assert n = 2, 'two organisations created';
  select count(*) into n from public.organisation_members where role = 'owner'; assert n = 2, 'two owners';
  select count(*) into n from public.profiles; assert n = 4, 'four profiles';
  select count(*) into n from public.organisations where company_size is null and name = 'Globex Ltd';
  assert n = 1, 'invalid company size ignored';
  select count(*) into n from public.audit_logs where action = 'organisation.registered'; assert n = 2, 'audited';
end $$;

-- Acting as Ada (Acme owner)
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111"}';
do $$
declare n int;
begin
  select count(*) into n from public.organisations; assert n = 1, 'Ada sees only Acme';
  select count(*) into n from public.organisations where name = 'Globex Ltd'; assert n = 0, 'Ada cannot see Globex';
  select count(*) into n from public.organisation_members; assert n = 1, 'Ada sees only Acme roster';
  select count(*) into n from public.profiles; assert n = 1, 'Ada sees only herself';
  select count(*) into n from public.audit_logs; assert n = 1, 'Ada sees only Acme audit log';
  select count(*) into n from public.platform_admins; assert n = 0, 'Ada is not a platform admin';

  update public.organisations set name = 'Globex Hacked' where name = 'Globex Ltd';
  get diagnostics n = row_count; assert n = 0, 'Ada cannot update Globex';

  update public.organisations set name = 'Acme Foods Plc' where name = 'Acme Foods';
  get diagnostics n = row_count; assert n = 1, 'Ada can update Acme settings';

  begin
    update public.organisations set status = 'suspended';
    assert false, 'status must not be client-editable';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.organisation_members (organisation_id, user_id, role)
    select id, '33333333-3333-3333-3333-333333333333', 'admin' from public.organisations limit 1;
    assert false, 'members must not be client-insertable';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.organisation_members set role = 'employee';
    assert false, 'roles must not be client-editable';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.platform_admins (user_id) values ('11111111-1111-1111-1111-111111111111');
    assert false, 'cannot self-grant platform admin';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Acting as Sam (no organisation)
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333"}';
do $$
declare n int;
begin
  select count(*) into n from public.organisations; assert n = 0, 'Sam sees no organisations';
  select count(*) into n from public.organisation_members; assert n = 0, 'Sam sees no members';
end $$;

-- Acting as the platform admin: organisation directory yes, tenant internals no.
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444"}';
do $$
declare n int;
begin
  select count(*) into n from public.organisations; assert n = 2, 'super admin sees directory';
  select count(*) into n from public.organisation_members; assert n = 0, 'super admin does not see rosters';
  select count(*) into n from public.audit_logs; assert n = 0, 'super admin does not see tenant audit logs';
end $$;

-- Anonymous visitors see nothing.
reset request.jwt.claims;
set local role anon;
do $$
begin
  perform 1 from public.organisations;
  assert false, 'anon must not read organisations';
exception when insufficient_privilege then null;
end $$;

reset role;
\echo 'foundation_rls: all checks passed'
rollback;
