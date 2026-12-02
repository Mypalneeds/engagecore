-- Public and private invite links.
-- Private: one person, single use, optionally locked to an email. Required for any admin/manager role.
-- Public: one shareable link for many employees, with an optional use limit and expiry. Always joins as Employee.

alter table public.invitations
  add column is_public boolean not null default false,
  add column max_uses int check (max_uses is null or max_uses between 1 and 10000),
  add column uses int not null default 0;

-- Elevated roles can never be granted through an open link.
create function private.check_invitation_role()
returns trigger language plpgsql set search_path = '' as $$
begin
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

create trigger invitations_check_role before insert or update on public.invitations
  for each row execute function private.check_invitation_role();

-- Create a public invite link for employees.
create function public.create_public_invite(
  p_org uuid,
  p_department uuid default null,
  p_days int default 30,
  p_max_uses int default null
)
returns public.invitations
language plpgsql security definer set search_path = '' as $$
declare v_inv public.invitations;
begin
  perform private.require_role(p_org, private.managers());
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'Choose an expiry between 1 and 365 days' using errcode = '22023';
  end if;
  if p_department is not null and not exists (
    select 1 from public.departments where id = p_department and organisation_id = p_org
  ) then
    raise exception 'Unknown department' using errcode = '22023';
  end if;

  insert into public.invitations (organisation_id, role, department_id, is_public, max_uses, expires_at, created_by)
  values (p_org, 'employee', p_department, true, p_max_uses, now() + make_interval(days => p_days), auth.uid())
  returning * into v_inv;

  perform private.audit(p_org, 'invitation.public_created', 'invitation', v_inv.id::text,
    jsonb_build_object('max_uses', p_max_uses, 'days', p_days));
  return v_inv;
end;
$$;
revoke all on function public.create_public_invite(uuid, uuid, int, int) from public, anon;
grant execute on function public.create_public_invite(uuid, uuid, int, int) to authenticated;

-- Join page lookup: a public link stays valid until it expires, is revoked or runs out of uses.
create or replace function public.get_invitation(p_token text)
returns table (organisation_name text, role public.org_role, email text, full_name text, valid boolean)
language sql stable security definer set search_path = '' as $$
  select o.name, i.role, i.email, i.full_name,
    (i.status = 'pending' and i.expires_at > now() and o.status = 'active'
      and (i.max_uses is null or i.uses < i.max_uses))
  from public.invitations i join public.organisations o on o.id = i.organisation_id
  where i.token = p_token;
$$;

create or replace function private.accept_invitation_for(p_token text, p_user uuid, p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_name text;
begin
  select * into v_inv from public.invitations where token = p_token for update;
  if v_inv.id is null or v_inv.status <> 'pending' or v_inv.expires_at <= now()
     or (v_inv.max_uses is not null and v_inv.uses >= v_inv.max_uses) then
    raise exception 'This invitation link is no longer valid' using errcode = '22023';
  end if;
  if not exists (select 1 from public.organisations where id = v_inv.organisation_id and status = 'active') then
    raise exception 'This organisation is not accepting new members right now' using errcode = '22023';
  end if;
  if v_inv.email is not null and lower(v_inv.email) <> lower(coalesce(p_email, '')) then
    raise exception 'This invitation was sent to a different email address' using errcode = '22023';
  end if;
  if exists (select 1 from public.organisation_members where organisation_id = v_inv.organisation_id and user_id = p_user) then
    raise exception 'You are already a member of this organisation' using errcode = '22023';
  end if;

  insert into public.organisation_members (organisation_id, user_id, role, department_id, employee_code, job_title)
  values (v_inv.organisation_id, p_user, v_inv.role, v_inv.department_id, v_inv.employee_code, v_inv.job_title);

  if v_inv.is_public then
    update public.invitations set uses = uses + 1 where id = v_inv.id;
  else
    update public.invitations set status = 'accepted', accepted_by = p_user, accepted_at = now(), uses = 1 where id = v_inv.id;
  end if;

  insert into public.audit_logs (organisation_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_inv.organisation_id, p_user, 'invitation.accepted', 'invitation', v_inv.id::text,
    jsonb_build_object('public', v_inv.is_public, 'role', v_inv.role));

  select nullif(full_name, '') into v_name from public.profiles where id = p_user;
  perform private.notify_roles(v_inv.organisation_id, private.managers(), 'New team member joined',
    coalesce(v_name, v_inv.full_name, p_email) || case when v_inv.is_public then ' joined through your public invite link.'
      else ' accepted their invitation.' end, '/admin/team');
  return v_inv.organisation_id;
end;
$$;
