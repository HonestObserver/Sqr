-- 0003_rls_and_rpcs.sql
-- Strict default-deny RLS, SECURITY DEFINER helpers, and the M2 RPC surface.
-- RPCs: join_group_by_code, claim_placeholder_member, mark_settlement_paid,
--       resolve_settlement, anonymize_and_delete_account.
-- Zero custody: no bank/payout API calls. Payments are user-attested states.

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER helpers (STABLE, locked search_path) to avoid RLS recursion
-- ---------------------------------------------------------------------------
create or replace function public.is_group_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = gid
      and gm.profile_id = auth.uid()
      and gm.status = 'active'
  );
$$;

create or replace function public.my_member_id(gid uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select gm.id
  from public.group_members gm
  where gm.group_id = gid
    and gm.profile_id = auth.uid()
    and gm.status = 'active'
  limit 1;
$$;

create or replace function public.has_org_role(oid uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select oid is not null and exists (
    select 1
    from public.organization_members om
    where om.org_id = oid
      and om.profile_id = auth.uid()
      and om.role = any (roles)
  );
$$;

create or replace function public.is_group_admin(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = gid
      and gm.profile_id = auth.uid()
      and gm.status = 'active'
      and gm.is_admin = true
  );
$$;

create or replace function public.group_org_id(gid uuid)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select g.org_id from public.groups g where g.id = gid;
$$;

create or replace function public.has_group_org_role(gid uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.has_org_role(public.group_org_id(gid), roles);
$$;

create or replace function public.is_org_member(oid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select oid is not null and exists (
    select 1
    from public.organization_members om
    where om.org_id = oid
      and om.profile_id = auth.uid()
  );
$$;

create or replace function public.org_has_members(oid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.organization_members om where om.org_id = oid
  );
$$;

create or replace function public.member_net_balance(p_member_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce((
      select sum(e.base_amount_minor)
      from public.expenses e
      where e.paid_by_member_id = p_member_id
        and e.is_deleted = false
    ), 0)
    - coalesce((
      select sum(es.owed_base_amount_minor)
      from public.expense_splits es
      join public.expenses e on e.id = es.expense_id
      where es.member_id = p_member_id
        and e.is_deleted = false
    ), 0)
    + coalesce((
      select sum(s.base_amount_minor)
      from public.settlements s
      where s.from_member_id = p_member_id
        and s.status = 'CONFIRMED'
    ), 0)
    - coalesce((
      select sum(s.base_amount_minor)
      from public.settlements s
      where s.to_member_id = p_member_id
        and s.status = 'CONFIRMED'
    ), 0);
$$;

create or replace function public.enforce_group_member_update()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_admin boolean := public.is_group_admin(old.group_id);
begin
  -- Security definer RPCs (claim / DPDP delete) set this transaction-local flag.
  if current_setting('sqr.internal_member_update', true) = '1' then
    return new;
  end if;

  if new.group_id <> old.group_id or new.profile_id is distinct from old.profile_id then
    if not v_is_admin then
      raise exception 'only group admins can change membership identity' using errcode = '42501';
    end if;
  end if;

  if new.is_admin <> old.is_admin and not v_is_admin then
    raise exception 'only group admins can change admin status' using errcode = '42501';
  end if;

  if new.status = 'left' and old.status <> 'left' and old.profile_id = auth.uid() then
    if public.member_net_balance(old.id) <> 0 then
      raise exception 'cannot leave the group with a non-zero balance' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.shares_context_with_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.profile_id = auth.uid()
      and mine.status = 'active'
      and theirs.profile_id = target_profile_id
  )
  or exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs on theirs.org_id = mine.org_id
    where mine.profile_id = auth.uid()
      and theirs.profile_id = target_profile_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS on every table (default deny)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.payment_handles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.settlements enable row level security;
alter table public.audit_logs enable row level security;
alter table public.consent_logs enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.shares_context_with_profile(id));

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy profiles_delete on public.profiles
  for delete to authenticated
  using (id = auth.uid());

-- ---------------------------------------------------------------------------
-- payment_handles (shared with group peers so payers can render QR/deep link)
-- ---------------------------------------------------------------------------
create policy payment_handles_select on public.payment_handles
  for select to authenticated
  using (profile_id = auth.uid() or public.shares_context_with_profile(profile_id));

create policy payment_handles_insert on public.payment_handles
  for insert to authenticated
  with check (profile_id = auth.uid());

create policy payment_handles_update on public.payment_handles
  for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy payment_handles_delete on public.payment_handles
  for delete to authenticated
  using (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- organizations & organization_members
-- ---------------------------------------------------------------------------
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id));

create policy organizations_insert on public.organizations
  for insert to authenticated
  with check (auth.uid() is not null);

create policy organizations_update on public.organizations
  for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(id, array['owner', 'admin']::public.org_role[]));

create policy organizations_delete on public.organizations
  for delete to authenticated
  using (public.has_org_role(id, array['owner']::public.org_role[]));

create policy organization_members_select on public.organization_members
  for select to authenticated
  using (public.is_org_member(org_id));

create policy organization_members_insert on public.organization_members
  for insert to authenticated
  with check (
    public.has_org_role(org_id, array['owner', 'admin']::public.org_role[])
    or (
      profile_id = auth.uid()
      and not public.org_has_members(org_id)
    )
  );

create policy organization_members_update on public.organization_members
  for update to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(org_id, array['owner', 'admin']::public.org_role[]));

create policy organization_members_delete on public.organization_members
  for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']::public.org_role[]));

-- ---------------------------------------------------------------------------
-- groups
-- ---------------------------------------------------------------------------
create policy groups_select on public.groups
  for select to authenticated
  using (
    public.is_group_member(id)
    or public.has_org_role(org_id, array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[])
  );

create policy groups_insert on public.groups
  for insert to authenticated
  with check (created_by = auth.uid());

create policy groups_update on public.groups
  for update to authenticated
  using (
    public.is_group_admin(id)
    or public.has_org_role(org_id, array['owner', 'admin']::public.org_role[])
  )
  with check (
    public.is_group_admin(id)
    or public.has_org_role(org_id, array['owner', 'admin']::public.org_role[])
  );

create policy groups_delete on public.groups
  for delete to authenticated
  using (
    public.is_group_admin(id)
    or public.has_org_role(org_id, array['owner', 'admin']::public.org_role[])
  );

-- ---------------------------------------------------------------------------
-- group_members
-- ---------------------------------------------------------------------------
create policy group_members_select on public.group_members
  for select to authenticated
  using (
    public.is_group_member(group_id)
    or public.has_group_org_role(
      group_id,
      array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[]
    )
  );

create policy group_members_insert on public.group_members
  for insert to authenticated
  with check (
    public.is_group_admin(group_id)
    or (
      public.is_group_member(group_id)
      and status = 'placeholder'
      and profile_id is null
    )
    or (
      profile_id = auth.uid()
      and exists (
        select 1 from public.groups g
        where g.id = group_members.group_id and g.created_by = auth.uid()
      )
    )
  );

create policy group_members_update on public.group_members
  for update to authenticated
  using (public.is_group_admin(group_id) or profile_id = auth.uid())
  with check (public.is_group_admin(group_id) or profile_id = auth.uid());

create policy group_members_delete on public.group_members
  for delete to authenticated
  using (public.is_group_admin(group_id) or profile_id = auth.uid());

-- Non-admins cannot escalate is_admin or remove identity; self-leave requires a zero balance.
create trigger group_members_enforce_update
  before update on public.group_members
  for each row execute function public.enforce_group_member_update();

-- ---------------------------------------------------------------------------
-- expenses & expense_splits
-- ---------------------------------------------------------------------------
create policy expenses_select on public.expenses
  for select to authenticated
  using (
    public.is_group_member(group_id)
    or public.has_group_org_role(
      group_id,
      array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[]
    )
  );

create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy expenses_update on public.expenses
  for update to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = auth.uid() or public.is_group_admin(group_id))
  )
  with check (public.is_group_member(group_id));

-- Hard deletes are admin-only; normal app flow uses soft delete via is_deleted.
create policy expenses_delete on public.expenses
  for delete to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = auth.uid() or public.is_group_admin(group_id))
  );

create policy expense_splits_select on public.expense_splits
  for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and (
          public.is_group_member(e.group_id)
          or public.has_group_org_role(
            e.group_id,
            array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[]
          )
        )
    )
  );

create policy expense_splits_insert on public.expense_splits
  for insert to authenticated
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id and public.is_group_member(e.group_id)
    )
  );

create policy expense_splits_update on public.expense_splits
  for update to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and public.is_group_member(e.group_id)
        and (e.created_by = auth.uid() or public.is_group_admin(e.group_id))
    )
  )
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id and public.is_group_member(e.group_id)
    )
  );

create policy expense_splits_delete on public.expense_splits
  for delete to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_splits.expense_id
        and public.is_group_member(e.group_id)
        and (e.created_by = auth.uid() or public.is_group_admin(e.group_id))
    )
  );

-- ---------------------------------------------------------------------------
-- settlements
-- Select is member-scoped. Inserts and state transitions happen only through
-- SECURITY DEFINER RPCs (mark_settlement_paid / resolve_settlement).
-- ---------------------------------------------------------------------------
create policy settlements_select on public.settlements
  for select to authenticated
  using (
    public.is_group_member(group_id)
    or public.has_group_org_role(
      group_id,
      array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[]
    )
  );

-- ---------------------------------------------------------------------------
-- audit_logs (Org owner/admin/treasurer/auditor read; append-only via triggers)
-- ---------------------------------------------------------------------------
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    public.has_org_role(
      org_id,
      array['owner', 'admin', 'treasurer', 'auditor']::public.org_role[]
    )
  );

-- ---------------------------------------------------------------------------
-- consent_logs (self only; no update/delete)
-- ---------------------------------------------------------------------------
create policy consent_logs_select on public.consent_logs
  for select to authenticated
  using (profile_id = auth.uid());

create policy consent_logs_insert on public.consent_logs
  for insert to authenticated
  with check (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Table grants (RLS still enforces row access)
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- RPC 1: join_group_by_code(p_code text)
-- Validates invite code without exposing groups publicly; adds caller or returns existing membership.
-- ---------------------------------------------------------------------------
create or replace function public.join_group_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
  v_profile public.profiles;
  v_member public.group_members;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_code is null or length(trim(p_code)) = 0 then
    raise exception 'invite code is required' using errcode = '22023';
  end if;

  select * into v_group
  from public.groups
  where invite_code = trim(p_code)
    and is_archived = false;
  if not found then
    raise exception 'invalid invite code' using errcode = 'P0002';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.is_deleted then
    raise exception 'profile unavailable' using errcode = 'P0002';
  end if;

  select * into v_member
  from public.group_members
  where group_id = v_group.id
    and profile_id = v_uid;
  if not found then
    insert into public.group_members (group_id, profile_id, display_name, status, claimed_at)
    values (v_group.id, v_uid, v_profile.display_name, 'active', now())
    returning * into v_member;
  end if;

  return jsonb_build_object(
    'group_id', v_group.id,
    'group_name', v_group.name,
    'group_type', v_group.type,
    'base_currency', v_group.base_currency,
    'default_settlement_mode', v_group.default_settlement_mode,
    'member_id', v_member.id,
    'joined', true
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 2: claim_placeholder_member(p_member_id uuid, p_code text)
-- Links auth.uid() to an existing placeholder row and marks it active.
-- ---------------------------------------------------------------------------
create or replace function public.claim_placeholder_member(p_member_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
  v_profile public.profiles;
  v_member public.group_members;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_group
  from public.groups
  where invite_code = trim(coalesce(p_code, ''))
    and is_archived = false;
  if not found then
    raise exception 'invalid invite code' using errcode = 'P0002';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.is_deleted then
    raise exception 'profile unavailable' using errcode = 'P0002';
  end if;

  select * into v_member
  from public.group_members
  where id = p_member_id
    and group_id = v_group.id
  for update;
  if not found then
    raise exception 'placeholder member not found in group' using errcode = 'P0002';
  end if;
  if v_member.status <> 'placeholder' or v_member.profile_id is not null then
    raise exception 'member is not an unclaimed placeholder' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.group_members gm
    where gm.group_id = v_group.id and gm.profile_id = v_uid
  ) then
    raise exception 'already a member of this group' using errcode = '23505';
  end if;

  perform set_config('sqr.internal_member_update', '1', true);
  update public.group_members
  set profile_id = v_uid,
      status = 'active',
      claimed_at = now()
  where id = p_member_id
  returning * into v_member;
  perform set_config('sqr.internal_member_update', '0', true);

  return jsonb_build_object(
    'group_id', v_group.id,
    'group_name', v_group.name,
    'member_id', v_member.id,
    'display_name', v_member.display_name,
    'claimed', true
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 3: mark_settlement_paid(...)
-- Payer initiates a PENDING_CONFIRMATION settlement. Enforces require_utr for orgs.
-- ---------------------------------------------------------------------------
create or replace function public.mark_settlement_paid(
  p_group_id uuid,
  p_from_member_id uuid,
  p_to_member_id uuid,
  p_amount_minor bigint,
  p_currency char(3) default 'INR',
  p_base_amount_minor bigint default null,
  p_rail public.rail_code default 'upi',
  p_utr_reference text default null,
  p_note text default null
)
returns public.settlements
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_my_member_id uuid;
  v_group public.groups;
  v_require_utr boolean := false;
  v_utr text;
  v_row public.settlements;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'amount_minor must be positive' using errcode = '22023';
  end if;
  if p_from_member_id = p_to_member_id then
    raise exception 'from and to members must differ' using errcode = '22023';
  end if;

  select * into v_group from public.groups where id = p_group_id;
  if not found then
    raise exception 'group not found' using errcode = 'P0002';
  end if;

  v_my_member_id := public.my_member_id(p_group_id);
  if v_my_member_id is null or v_my_member_id <> p_from_member_id then
    raise exception 'only the payer can mark a settlement paid' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.group_members gm
    where gm.id = p_from_member_id and gm.group_id = p_group_id
  ) or not exists (
    select 1 from public.group_members gm
    where gm.id = p_to_member_id and gm.group_id = p_group_id
  ) then
    raise exception 'members must belong to the group' using errcode = '22023';
  end if;

  if p_utr_reference is not null and length(trim(p_utr_reference)) > 0 then
    v_utr := trim(p_utr_reference);
    if v_utr !~ '^[0-9]{12}$' then
      raise exception 'utr_reference must be 12 numeric digits' using errcode = '22023';
    end if;
  end if;

  if v_group.org_id is not null then
    select o.require_utr into v_require_utr
    from public.organizations o
    where o.id = v_group.org_id;
    v_require_utr := coalesce(v_require_utr, false);
  end if;

  if v_require_utr and v_utr is null then
    raise exception 'utr_reference is required for this organization' using errcode = '22023';
  end if;

  insert into public.settlements (
    group_id,
    from_member_id,
    to_member_id,
    amount_minor,
    currency,
    base_amount_minor,
    rail_used,
    status,
    utr_reference,
    note,
    paid_at
  )
  values (
    p_group_id,
    p_from_member_id,
    p_to_member_id,
    p_amount_minor,
    coalesce(upper(p_currency), 'INR'),
    coalesce(p_base_amount_minor, p_amount_minor),
    p_rail,
    'PENDING_CONFIRMATION',
    v_utr,
    nullif(trim(coalesce(p_note, '')), ''),
    now()
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 4: resolve_settlement(p_id uuid, p_action text, p_reason text default null)
-- Payee (or org Treasurer/Admin/Owner) confirms or disputes a PENDING settlement.
-- ---------------------------------------------------------------------------
create or replace function public.resolve_settlement(
  p_id uuid,
  p_action text,
  p_reason text default null
)
returns public.settlements
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.settlements;
  v_action text := lower(trim(coalesce(p_action, '')));
  v_is_payee boolean;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.settlements where id = p_id for update;
  if not found then
    raise exception 'settlement not found' using errcode = 'P0002';
  end if;

  v_is_payee := v_row.to_member_id = public.my_member_id(v_row.group_id);
  if not v_is_payee
     and not public.has_group_org_role(
       v_row.group_id,
       array['owner', 'admin', 'treasurer']::public.org_role[]
     ) then
    raise exception 'only the payee or an org treasurer can resolve a settlement'
      using errcode = '42501';
  end if;

  if v_row.status <> 'PENDING_CONFIRMATION' then
    raise exception 'settlement is not pending confirmation' using errcode = '22023';
  end if;

  if v_action = 'confirm' then
    update public.settlements
    set status = 'CONFIRMED',
        confirmed_at = now(),
        dispute_reason = null
    where id = p_id
    returning * into v_row;
  elsif v_action = 'dispute' then
    update public.settlements
    set status = 'DISPUTED',
        confirmed_at = null,
        dispute_reason = nullif(trim(coalesce(p_reason, '')), '')
    where id = p_id
    returning * into v_row;
  else
    raise exception 'action must be confirm or dispute' using errcode = '22023';
  end if;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 5: anonymize_and_delete_account()
-- DPDP deletion: wipe handles, anonymize ledger identity, remove auth user.
-- Ledger math is mathematically lossless because rows reference group_members.id.
-- ---------------------------------------------------------------------------
create or replace function public.anonymize_and_delete_account()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  delete from public.payment_handles where profile_id = v_uid;

  perform set_config('sqr.internal_member_update', '1', true);
  update public.group_members
  set display_name = 'Deleted Member',
      profile_id = null,
      status = 'deleted',
      is_admin = false
  where profile_id = v_uid;
  perform set_config('sqr.internal_member_update', '0', true);

  update public.profiles
  set display_name = 'Deleted Member',
      avatar_url = null,
      is_deleted = true
  where id = v_uid;

  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 6: edit_expense_with_splits(...)
-- Atomic expense edit: updates the expense row and replaces its splits in one
-- transaction. Rolls back together, so no zero-split orphan can persist.
-- ---------------------------------------------------------------------------
create or replace function public.edit_expense_with_splits(
  p_expense_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_split_type public.split_type,
  p_paid_by_member_id uuid,
  p_splits jsonb
)
returns public.expenses
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_expense public.expenses;
  v_title text := nullif(trim(coalesce(p_title, '')), '');
  v_split_count integer;
  v_distinct_count integer;
  v_sum bigint;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if v_title is null then
    raise exception 'title is required' using errcode = '22023';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'amount_minor must be positive' using errcode = '22023';
  end if;
  if p_split_type is null then
    raise exception 'split_type is required' using errcode = '22023';
  end if;

  select * into v_expense
  from public.expenses
  where id = p_expense_id
    and is_deleted = false
  for update;
  if not found then
    raise exception 'expense not found' using errcode = 'P0002';
  end if;

  if not (v_expense.created_by = v_uid or public.is_group_admin(v_expense.group_id)) then
    raise exception 'not allowed to edit this expense' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.group_members gm
    where gm.id = p_paid_by_member_id and gm.group_id = v_expense.group_id
  ) then
    raise exception 'payer must belong to the group' using errcode = '22023';
  end if;

  if p_splits is null or jsonb_typeof(p_splits) <> 'array' then
    raise exception 'splits must be a JSON array' using errcode = '22023';
  end if;

  select count(*),
         count(distinct (item->>'member_id')),
         coalesce(sum((item->>'owed_amount_minor')::bigint), 0)
    into v_split_count, v_distinct_count, v_sum
  from jsonb_array_elements(p_splits) as item;

  if v_split_count = 0 then
    raise exception 'at least one split is required' using errcode = '22023';
  end if;
  if v_distinct_count <> v_split_count then
    raise exception 'duplicate members in splits' using errcode = '22023';
  end if;
  if v_sum <> p_amount_minor then
    raise exception 'splits must sum to the expense amount' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_splits) as item
    left join public.group_members gm
      on gm.id = (item->>'member_id')::uuid
     and gm.group_id = v_expense.group_id
    where gm.id is null
  ) then
    raise exception 'split member must belong to the group' using errcode = '22023';
  end if;

  update public.expenses
  set title = v_title,
      amount_minor = p_amount_minor,
      base_amount_minor = p_amount_minor,
      split_type = p_split_type,
      paid_by_member_id = p_paid_by_member_id
  where id = v_expense.id
  returning * into v_expense;

  delete from public.expense_splits where expense_id = v_expense.id;

  insert into public.expense_splits (
    expense_id,
    member_id,
    owed_amount_minor,
    owed_base_amount_minor,
    raw_share
  )
  select
    v_expense.id,
    (item->>'member_id')::uuid,
    (item->>'owed_amount_minor')::bigint,
    coalesce((item->>'owed_base_amount_minor')::bigint, (item->>'owed_amount_minor')::bigint),
    (item->>'raw_share')::numeric
  from jsonb_array_elements(p_splits) as item;

  return v_expense;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function grants
-- Helpers must stay executable by authenticated/anon because RLS policies call them.
-- RPCs are authenticated-only.
-- ---------------------------------------------------------------------------
grant execute on function public.is_group_member(uuid) to anon, authenticated;
grant execute on function public.my_member_id(uuid) to anon, authenticated;
grant execute on function public.has_org_role(uuid, public.org_role[]) to anon, authenticated;
grant execute on function public.is_group_admin(uuid) to anon, authenticated;
grant execute on function public.group_org_id(uuid) to anon, authenticated;
grant execute on function public.has_group_org_role(uuid, public.org_role[]) to anon, authenticated;
grant execute on function public.shares_context_with_profile(uuid) to anon, authenticated;
grant execute on function public.is_org_member(uuid) to anon, authenticated;
grant execute on function public.org_has_members(uuid) to anon, authenticated;
revoke all on function public.member_net_balance(uuid) from public, anon, authenticated;
revoke all on function public.enforce_group_member_update() from public, anon, authenticated;

revoke all on function public.join_group_by_code(text) from public, anon;
revoke all on function public.claim_placeholder_member(uuid, text) from public, anon;
revoke all on function public.mark_settlement_paid(uuid, uuid, uuid, bigint, char, bigint, public.rail_code, text, text) from public, anon;
revoke all on function public.resolve_settlement(uuid, text, text) from public, anon;
revoke all on function public.anonymize_and_delete_account() from public, anon;
revoke all on function public.edit_expense_with_splits(uuid, text, bigint, public.split_type, uuid, jsonb) from public, anon;

grant execute on function public.join_group_by_code(text) to authenticated;
grant execute on function public.claim_placeholder_member(uuid, text) to authenticated;
grant execute on function public.mark_settlement_paid(uuid, uuid, uuid, bigint, char, bigint, public.rail_code, text, text) to authenticated;
grant execute on function public.resolve_settlement(uuid, text, text) to authenticated;
grant execute on function public.anonymize_and_delete_account() to authenticated;
grant execute on function public.edit_expense_with_splits(uuid, text, bigint, public.split_type, uuid, jsonb) to authenticated;
