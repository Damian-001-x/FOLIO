-- Complete the admin-invite flow: consume the pending invite in the auth
-- trigger and honor the make_super_admin flag stored by the server-side API.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_count integer;
  v_allow_signups boolean;
  v_require_approval boolean;
  v_default_role text;
  v_assigned_role text;
  v_assigned_status text;
  v_is_super boolean;
  v_via_invite boolean := false;
  v_full_name text;
  v_invite record;
begin
  perform pg_advisory_xact_lock(741852963);

  select count(*) into v_count from public.profiles;
  select allow_signups, require_approval, default_signup_role
    into v_allow_signups, v_require_approval, v_default_role
    from public.system_settings
    where id = 1;

  select * into v_invite
    from public.admin_pending_invites
    where lower(email) = lower(new.email) and expires_at > now()
    limit 1;
  v_via_invite := found;

  if v_count = 0 then
    v_assigned_role := 'admin';
    v_assigned_status := 'active';
    v_is_super := true;
    delete from public.admin_pending_invites where lower(email) = lower(new.email);
  elsif v_via_invite then
    v_assigned_role := v_invite.assigned_role;
    v_assigned_status := 'active';
    v_is_super := v_invite.make_super_admin;
    delete from public.admin_pending_invites where lower(email) = lower(new.email);
  else
    if coalesce(v_allow_signups, true) = false then
      raise exception 'Public registration is currently disabled by the administrator.';
    end if;
    v_assigned_role := coalesce(v_default_role, 'author');
    v_assigned_status := case when coalesce(v_require_approval, false) then 'pending' else 'active' end;
    v_is_super := false;
  end if;

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, email, full_name, role, is_super_admin, status)
  values (new.id, new.email, v_full_name, v_assigned_role, v_is_super, v_assigned_status)
  on conflict (id) do nothing;

  insert into public.audit_logs (actor_id, actor_email, action, target_type, target_id, details)
  values (
    new.id,
    new.email,
    case when v_is_super and v_count = 0 then 'system.bootstrap_super_admin' else 'user.registered' end,
    'profile',
    new.id::text,
    jsonb_build_object('role', v_assigned_role, 'status', v_assigned_status, 'via_admin_invite', v_via_invite)
  );

  return new;
end;
$$;
