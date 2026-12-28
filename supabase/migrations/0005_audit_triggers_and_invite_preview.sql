-- 0005_audit_triggers_and_invite_preview.sql
-- M5: append-only org audit triggers + invite preview RPC for /join/<code>.

-- ---------------------------------------------------------------------------
-- Audit log write triggers: record org-scoped expense and settlement writes.
-- Non-org groups (org_id IS NULL) are skipped. audit_logs stays immutable.
-- ---------------------------------------------------------------------------
create or replace function public.log_org_ledger_audit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
  v_org_id uuid;
  v_entity_id uuid;
  v_action text;
  v_payload jsonb;
begin
  if tg_table_name = 'expenses' then
    v_group_id := new.group_id;
    v_entity_id := new.id;
    v_action := case when tg_op = 'INSERT' then 'expense.created' else 'expense.updated' end;
    v_payload := jsonb_build_object(
      'title', new.title,
      'amount_minor', new.amount_minor,
      'base_amount_minor', new.base_amount_minor,
      'split_type', new.split_type,
      'paid_by_member_id', new.paid_by_member_id,
      'is_deleted', new.is_deleted,
      'updated_at', new.updated_at
    );
    if tg_op = 'UPDATE' and old.is_deleted is distinct from new.is_deleted then
      v_action := case when new.is_deleted then 'expense.deleted' else 'expense.restored' end;
    end if;
  elsif tg_table_name = 'settlements' then
    v_group_id := new.group_id;
    v_entity_id := new.id;
    v_action := case when tg_op = 'INSERT' then 'settlement.created' else 'settlement.updated' end;
    v_payload := jsonb_build_object(
      'from_member_id', new.from_member_id,
      'to_member_id', new.to_member_id,
      'amount_minor', new.amount_minor,
      'base_amount_minor', new.base_amount_minor,
      'status', new.status,
      'rail_used', new.rail_used,
      'utr_reference', new.utr_reference,
      'dispute_reason', new.dispute_reason
    );
    if tg_op = 'UPDATE' and old.status is distinct from new.status then
      v_action := 'settlement.' || lower(new.status::text);
      v_payload := v_payload || jsonb_build_object('previous_status', old.status);
    end if;
  else
    return new;
  end if;

  select g.org_id into v_org_id from public.groups g where g.id = v_group_id;
  if v_org_id is null then
    return new;
  end if;

  insert into public.audit_logs (
    org_id,
    group_id,
    actor_profile_id,
    entity_type,
    entity_id,
    action,
    payload
  )
  values (
    v_org_id,
    v_group_id,
    auth.uid(),
    tg_table_name,
    v_entity_id,
    v_action,
    v_payload
  );

  return new;
end;
$$;

create trigger expenses_org_audit
  after insert or update on public.expenses
  for each row execute function public.log_org_ledger_audit();

create trigger settlements_org_audit
  after insert or update on public.settlements
  for each row execute function public.log_org_ledger_audit();

-- Append-only guard: audit rows cannot be changed or removed.
create or replace function public.audit_logs_block_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;

create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.audit_logs_block_mutation();

revoke insert, update, delete on public.audit_logs from authenticated;

-- ---------------------------------------------------------------------------
-- RPC: preview_group_invite(p_code text)
-- Authenticated invite preview without joining: group summary + unclaimed
-- placeholder members that can be claimed via claim_placeholder_member.
-- ---------------------------------------------------------------------------
create or replace function public.preview_group_invite(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_group public.groups;
  v_member_count integer;
  v_placeholders jsonb;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_group
  from public.groups
  where invite_code = trim(coalesce(p_code, ''))
    and is_archived = false;
  if not found then
    raise exception 'invalid invite code' using errcode = 'P0002';
  end if;

  select count(*) into v_member_count
  from public.group_members gm
  where gm.group_id = v_group.id
    and gm.status <> 'left';

  select coalesce(
    jsonb_agg(
      jsonb_build_object('member_id', gm.id, 'display_name', gm.display_name)
      order by gm.display_name
    ),
    '[]'::jsonb
  )
    into v_placeholders
  from public.group_members gm
  where gm.group_id = v_group.id
    and gm.status = 'placeholder'
    and gm.profile_id is null;

  return jsonb_build_object(
    'group_id', v_group.id,
    'group_name', v_group.name,
    'group_type', v_group.type,
    'base_currency', v_group.base_currency,
    'member_count', v_member_count,
    'placeholders', v_placeholders
  );
end;
$$;

revoke all on function public.preview_group_invite(text) from public, anon;
grant execute on function public.preview_group_invite(text) to authenticated;
