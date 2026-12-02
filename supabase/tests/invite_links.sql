-- Public vs private invite links. Runs in a transaction and rolls back.
begin;
create temp table c (k text primary key, v text);
grant all on c to authenticated, anon;

insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000001', 'boss@initech.test',
   '{"signup_type":"organisation","full_name":"Bill Boss","organisation_name":"Initech"}');
insert into c select 'org', id::text from public.organisations where name = 'Initech';

set local role authenticated;
set local request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000001"}';
insert into c select 'pub', token from public.create_public_invite((select v::uuid from c where k='org'), null, 30, 2);
do $$ begin
  -- Admin roles need an email; public links can't carry them.
  begin
    perform public.create_invitations((select v::uuid from c where k='org'), '[{"full_name":"No email","role":"admin"}]');
    assert false, 'admin invite without email must fail';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.invitations (organisation_id, role, is_public) values ((select v::uuid from c where k='org'), 'admin', true);
    assert false, 'client cannot insert invitations';
  exception when insufficient_privilege then null;
  end;
end $$;
insert into c select 'adm', token from public.create_invitations((select v::uuid from c where k='org'),
  '[{"email":"peter@initech.test","full_name":"Peter","role":"admin"}]');
reset role;

-- Public link: two people join, third is refused (max 2 uses), link stays pending.
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000002', 'one@initech.test', jsonb_build_object('signup_type','invitation','full_name','One','invite_token',(select v from c where k='pub'))),
  ('c0000000-0000-0000-0000-000000000003', 'two@gmail.test', jsonb_build_object('signup_type','invitation','full_name','Two','invite_token',(select v from c where k='pub')));
do $$ begin
  assert (select uses from public.invitations where token = (select v from c where k='pub')) = 2, 'two uses';
  assert (select count(*) from public.organisation_members where organisation_id = (select v::uuid from c where k='org') and role = 'employee') = 2, 'two employees';
  assert not (select valid from public.get_invitation((select v from c where k='pub'))), 'exhausted link invalid';
  begin
    insert into auth.users (email, raw_user_meta_data) values ('three@x.test',
      jsonb_build_object('signup_type','invitation','invite_token',(select v from c where k='pub')));
    assert false, 'max uses enforced';
  exception when invalid_parameter_value then null;
  end;
end $$;

-- Private admin link: wrong email refused, right email becomes admin, then link is used up.
do $$ begin
  begin
    insert into auth.users (email, raw_user_meta_data) values ('mallory@x.test',
      jsonb_build_object('signup_type','invitation','invite_token',(select v from c where k='adm')));
    assert false, 'admin invite is email-locked';
  exception when invalid_parameter_value then null;
  end;
end $$;
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0000000-0000-0000-0000-000000000004', 'Peter@initech.test', jsonb_build_object('signup_type','invitation','full_name','Peter','invite_token',(select v from c where k='adm')));
do $$ begin
  assert (select role from public.organisation_members where user_id = 'c0000000-0000-0000-0000-000000000004') = 'admin', 'peter is admin';
  assert (select status from public.invitations where token = (select v from c where k='adm')) = 'accepted', 'private link used up';
end $$;

-- Existing member reusing a public link is refused.
update public.invitations set max_uses = null where token = (select v from c where k='pub');
set local role authenticated;
set local request.jwt.claims = '{"sub":"c0000000-0000-0000-0000-000000000002"}';
do $$ begin
  begin
    perform public.accept_invitation((select v from c where k='pub'));
    assert false, 'already a member';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.create_public_invite((select v::uuid from c where k='org'));
    assert false, 'employee cannot create public link';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'invite_links: all checks passed';
rollback;
