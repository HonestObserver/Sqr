-- 0002_ledger_and_audit.sql
-- Immutable-source-of-truth ledger tables, settlement state, audit and consent logs.
-- All monetary amounts are BIGINT minor units (paise/cents).

create type public.settlement_status as enum (
  'PENDING_CONFIRMATION', 'CONFIRMED', 'DISPUTED', 'CANCELLED'
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- expenses
-- ---------------------------------------------------------------------------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title text not null,
  notes text,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'INR',
  base_currency char(3) not null default 'INR',
  exchange_rate numeric(18, 8) not null default 1.0 check (exchange_rate > 0),
  base_amount_minor bigint not null check (base_amount_minor > 0),
  paid_by_member_id uuid not null references public.group_members (id),
  split_type public.split_type not null default 'equal',
  category text,
  incurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create index expenses_group_active_idx
  on public.expenses (group_id, is_deleted, incurred_at desc);

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- expense_splits
-- ---------------------------------------------------------------------------
create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id),
  owed_amount_minor bigint not null check (owed_amount_minor >= 0),
  owed_base_amount_minor bigint not null check (owed_base_amount_minor >= 0),
  raw_share numeric(12, 4),
  unique (expense_id, member_id)
);

create index expense_splits_member_idx on public.expense_splits (member_id);

-- ---------------------------------------------------------------------------
-- settlements (user-attested soft confirmations only; zero custody)
-- ---------------------------------------------------------------------------
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_member_id uuid not null references public.group_members (id),
  to_member_id uuid not null references public.group_members (id),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null default 'INR',
  exchange_rate numeric(18, 8) not null default 1.0 check (exchange_rate > 0),
  base_amount_minor bigint not null check (base_amount_minor > 0),
  rail_used public.rail_code,
  status public.settlement_status not null default 'PENDING_CONFIRMATION',
  utr_reference text,
  note text,
  paid_at timestamptz not null default now(),
  confirmed_at timestamptz,
  dispute_reason text,
  check (from_member_id <> to_member_id)
);

create index settlements_group_status_idx
  on public.settlements (group_id, status);

-- ---------------------------------------------------------------------------
-- audit_logs (append-only for Org workspaces; triggers/service role only)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  group_id uuid references public.groups (id) on delete set null,
  actor_profile_id uuid references public.profiles (id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_org_created_idx on public.audit_logs (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- consent_logs (DPDP proof of consent)
-- ---------------------------------------------------------------------------
create table public.consent_logs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  policy_version text not null,
  purpose text not null,
  accepted_at timestamptz not null default now()
);

create index consent_logs_profile_idx on public.consent_logs (profile_id);
