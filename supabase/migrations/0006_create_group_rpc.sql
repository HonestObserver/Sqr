-- 0006_create_group_rpc.sql
-- Atomic group creation RPC that respects org scoping and adds the creator
-- as an active group_members admin row. Personal (non-org) groups have org_id = null.

create or replace function public.create_group(
  p_name text,
  p_type public.group_type default 'group',
  p_org_id uuid default null,
  p_base_currency char(3) default 'INR',
  p_default_settlement_mode public.settlement_mode default 'simplified'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_currency char(3) := upper(trim(coalesce(p_base_currency, 'INR')));
  v_profile_name text;
  v_invite_code text;
  v_group public.groups;
  v_member public.group_members;
  v_attempt int := 0;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if length(v_clean_name) = 0 then
    raise exception 'group name is required' using errcode = '22023';
  end if;

  if length(v_clean_name) > 80 then
    raise exception 'group name must be 80 characters or fewer' using errcode = '22023';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'base_currency must be a 3-letter ISO code' using errcode = '22023';
  end if;

  if p_org_id is not null and not public.has_org_role(
    p_org_id,
    array['owner', 'admin', 'treasurer']::public.org_role[]
  ) then
    raise exception 'insufficient organization role to create group' using errcode = '42501';
  end if;

  select p.display_name into v_profile_name
  from public.profiles p
  where p.id = v_uid and p.is_deleted = false;

  if v_profile_name is null or length(trim(v_profile_name)) = 0 then
    select coalesce(nullif(trim(split_part(u.email, '@', 1)), ''), 'Member')
    into v_profile_name
    from auth.users u
    where u.id = v_uid;
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_invite_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.groups (
        org_id,
        name,
        type,
        invite_code,
        base_currency,
        default_settlement_mode,
        created_by
      )
      values (
        p_org_id,
        v_clean_name,
        coalesce(p_type, 'group'),
        v_invite_code,
        v_currency,
        coalesce(p_default_settlement_mode, 'simplified'),
        v_uid
      )
      returning * into v_group;
      exit;
    exception when unique_violation then
      if v_attempt >= 5 then
        raise exception 'could not generate a unique invite code' using errcode = '23505';
      end if;
    end;
  end loop;

  insert into public.group_members (
    group_id,
    profile_id,
    display_name,
    status,
    is_admin,
    claimed_at
  )
  values (
    v_group.id,
    v_uid,
    coalesce(nullif(trim(v_profile_name), ''), 'Member'),
    'active',
    true,
    now()
  )
  returning * into v_member;

  return jsonb_build_object(
    'group_id', v_group.id,
    'name', v_group.name,
    'type', v_group.type,
    'org_id', v_group.org_id,
    'invite_code', v_group.invite_code,
    'base_currency', v_group.base_currency,
    'default_settlement_mode', v_group.default_settlement_mode,
    'member_id', v_member.id
  );
end;
$$;

revoke all on function public.create_group(text, public.group_type, uuid, char, public.settlement_mode) from public, anon;
grant execute on function public.create_group(text, public.group_type, uuid, char, public.settlement_mode) to authenticated;
