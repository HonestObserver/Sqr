/**
 * Ledger data access and row -> pure-engine mapping.
 * No React imports; uses the bigint engine for all balance calculations.
 */
import { computeNetBalances } from '../engine/balances';
import { simplifyLedger } from '../engine/simplified';
import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  MemberStatus,
  SettlementStatus,
  SplitType,
  TransferEdge,
} from '../engine/types';
import type { SqrSupabaseClient } from './client';
import type {
  ExpenseRow,
  ExpenseSplitRow,
  GroupMemberRow,
  GroupRow,
  PaymentHandleRow,
  SettlementRow,
} from './database.types';

function toBigInt(value: number | string | bigint): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(Math.trunc(value));
  return BigInt(value);
}

export function toLedgerMembers(rows: readonly GroupMemberRow[]): LedgerMember[] {
  return rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    status: row.status as MemberStatus,
  }));
}

export function toLedgerExpenses(
  expenses: readonly ExpenseRow[],
  splits: readonly ExpenseSplitRow[],
): LedgerExpense[] {
  const byExpense = new Map<string, ExpenseSplitRow[]>();
  for (const split of splits) {
    const list = byExpense.get(split.expense_id);
    if (list) list.push(split);
    else byExpense.set(split.expense_id, [split]);
  }

  return expenses.map((expense) => ({
    id: expense.id,
    title: expense.title,
    paidByMemberId: expense.paid_by_member_id,
    amountMinor: toBigInt(expense.base_amount_minor),
    currency: expense.base_currency,
    splitType: expense.split_type as SplitType,
    isDeleted: expense.is_deleted,
    splits: (byExpense.get(expense.id) ?? []).map((split) => ({
      memberId: split.member_id,
      owedMinor: toBigInt(split.owed_base_amount_minor),
    })),
  }));
}

export function toLedgerSettlements(rows: readonly SettlementRow[]): LedgerSettlement[] {
  return rows.map((row) => ({
    id: row.id,
    fromMemberId: row.from_member_id,
    toMemberId: row.to_member_id,
    amountMinor: toBigInt(row.base_amount_minor),
    status: row.status as SettlementStatus,
  }));
}

export interface GroupLedgerData {
  group: GroupRow;
  members: GroupMemberRow[];
  expenses: ExpenseRow[];
  splits: ExpenseSplitRow[];
  settlements: SettlementRow[];
  /** Payment handles for members in the group (for UPI deep link / QR). */
  paymentHandles: PaymentHandleRow[];
  /** True when the group org requires a UTR on settlements. */
  requireUtr: boolean;
  /** True when the viewer can resolve settlements as org owner/admin/treasurer. */
  canResolveSettlements: boolean;
  myMemberId: string | null;
  viewerProfileId: string | null;
  isAdmin: boolean;
}

export interface LedgerFetchResult<T> {
  data: T;
  error: string | null;
}

export async function fetchGroupLedger(
  supabase: SqrSupabaseClient,
  groupId: string,
): Promise<LedgerFetchResult<GroupLedgerData | null>> {
  const { data: group, error: groupError } = await supabase
    .from('groups')
    .select('*')
    .eq('id', groupId)
    .maybeSingle();

  if (groupError) return { data: null, error: groupError.message };
  if (!group) return { data: null, error: 'Group not found or you do not have access.' };

  const [membersRes, expensesRes, settlementsRes, userRes] = await Promise.all([
    supabase.from('group_members').select('*').eq('group_id', groupId).order('display_name'),
    supabase
      .from('expenses')
      .select('*')
      .eq('group_id', groupId)
      .eq('is_deleted', false)
      .order('incurred_at', { ascending: false }),
    supabase
      .from('settlements')
      .select('*')
      .eq('group_id', groupId)
      .order('paid_at', { ascending: false }),
    supabase.auth.getUser(),
  ]);

  if (membersRes.error) return { data: null, error: membersRes.error.message };
  if (expensesRes.error) return { data: null, error: expensesRes.error.message };
  if (settlementsRes.error) return { data: null, error: settlementsRes.error.message };

  const expenses = expensesRes.data ?? [];
  let splits: ExpenseSplitRow[] = [];
  if (expenses.length > 0) {
    const splitsRes = await supabase
      .from('expense_splits')
      .select('*')
      .in(
        'expense_id',
        expenses.map((expense) => expense.id),
      );
    if (splitsRes.error) return { data: null, error: splitsRes.error.message };
    splits = splitsRes.data ?? [];
  }

  const members = membersRes.data ?? [];
  const viewerProfileId = userRes.data.user?.id ?? null;
  const myMembership = members.find((member) => member.profile_id === viewerProfileId);

  const memberProfileIds = [
    ...new Set(
      members
        .map((member) => member.profile_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  let paymentHandles: PaymentHandleRow[] = [];
  if (memberProfileIds.length > 0) {
    const handlesRes = await supabase
      .from('payment_handles')
      .select('*')
      .in('profile_id', memberProfileIds);
    if (!handlesRes.error) paymentHandles = handlesRes.data ?? [];
  }

  let requireUtr = false;
  let canResolveSettlements = false;
  if (group.org_id) {
    const orgRes = await supabase
      .from('organizations')
      .select('require_utr')
      .eq('id', group.org_id)
      .maybeSingle();
    requireUtr = Boolean(orgRes.data?.require_utr);
    if (viewerProfileId) {
      const roleRes = await supabase
        .from('organization_members')
        .select('role')
        .eq('org_id', group.org_id)
        .eq('profile_id', viewerProfileId)
        .maybeSingle();
      const role = roleRes.data?.role;
      canResolveSettlements =
        role === 'owner' || role === 'admin' || role === 'treasurer';
    }
  }

  return {
    data: {
      group,
      members,
      expenses,
      splits,
      settlements: settlementsRes.data ?? [],
      paymentHandles,
      requireUtr,
      canResolveSettlements,
      myMemberId: myMembership?.id ?? null,
      viewerProfileId,
      isAdmin: myMembership?.is_admin ?? false,
    },
    error: null,
  };
}

export interface DashboardGroupSummary {
  group: GroupRow;
  members: GroupMemberRow[];
  myMemberId: string;
  myNetMinor: bigint;
  transfers: TransferEdge[];
  pendingIncoming: SettlementRow[];
}

export async function fetchDashboardGroups(
  supabase: SqrSupabaseClient,
  profileId: string,
): Promise<LedgerFetchResult<DashboardGroupSummary[]>> {
  const { data: memberships, error: membershipError } = await supabase
    .from('group_members')
    .select('id, group_id')
    .eq('profile_id', profileId)
    .eq('status', 'active');

  if (membershipError) return { data: [], error: membershipError.message };
  if (!memberships || memberships.length === 0) return { data: [], error: null };

  const groupIds = [...new Set(memberships.map((membership) => membership.group_id))];

  const [groupsRes, membersRes, expensesRes, settlementsRes, orgRolesRes] =
    await Promise.all([
      supabase
        .from('groups')
        .select('*')
        .in('id', groupIds)
        .eq('is_archived', false)
        .order('name'),
      supabase.from('group_members').select('*').in('group_id', groupIds).order('display_name'),
      supabase
        .from('expenses')
        .select('*')
        .in('group_id', groupIds)
        .eq('is_deleted', false),
      supabase.from('settlements').select('*').in('group_id', groupIds),
      supabase
        .from('organization_members')
        .select('org_id, role')
        .eq('profile_id', profileId),
    ]);

  if (groupsRes.error) return { data: [], error: groupsRes.error.message };
  if (membersRes.error) return { data: [], error: membersRes.error.message };
  if (expensesRes.error) return { data: [], error: expensesRes.error.message };
  if (settlementsRes.error) return { data: [], error: settlementsRes.error.message };

  const resolverOrgIds = new Set(
    (orgRolesRes.data ?? [])
      .filter((row) => row.role === 'owner' || row.role === 'admin' || row.role === 'treasurer')
      .map((row) => row.org_id),
  );

  const groups = groupsRes.data ?? [];
  const allMembers = membersRes.data ?? [];
  const allExpenses = expensesRes.data ?? [];
  const allSettlements = settlementsRes.data ?? [];

  let allSplits: ExpenseSplitRow[] = [];
  if (allExpenses.length > 0) {
    const splitsRes = await supabase
      .from('expense_splits')
      .select('*')
      .in(
        'expense_id',
        allExpenses.map((expense) => expense.id),
      );
    if (splitsRes.error) return { data: [], error: splitsRes.error.message };
    allSplits = splitsRes.data ?? [];
  }

  const summaries: DashboardGroupSummary[] = [];

  for (const group of groups) {
    const membership = memberships.find((item) => item.group_id === group.id);
    if (!membership) continue;

    const members = allMembers.filter((member) => member.group_id === group.id);
    const expenses = allExpenses.filter((expense) => expense.group_id === group.id);
    const expenseIds = new Set(expenses.map((expense) => expense.id));
    const splits = allSplits.filter((split) => expenseIds.has(split.expense_id));
    const settlements = allSettlements.filter((settlement) => settlement.group_id === group.id);

    const ledgerMembers = toLedgerMembers(members);
    const ledgerExpenses = toLedgerExpenses(expenses, splits);
    const ledgerSettlements = toLedgerSettlements(settlements);

    const net = computeNetBalances(ledgerMembers, ledgerExpenses, ledgerSettlements);
    const transfers = simplifyLedger(ledgerMembers, ledgerExpenses, ledgerSettlements);
    const resolverForGroup =
      group.org_id !== null && resolverOrgIds.has(group.org_id);
    const pendingIncoming = settlements
      .filter(
        (settlement) =>
          settlement.status === 'PENDING_CONFIRMATION' &&
          (settlement.to_member_id === membership.id || resolverForGroup),
      )
      .sort((a, b) => (a.paid_at < b.paid_at ? 1 : a.paid_at > b.paid_at ? -1 : 0));

    summaries.push({
      group,
      members,
      myMemberId: membership.id,
      myNetMinor: net[membership.id] ?? 0n,
      transfers,
      pendingIncoming,
    });
  }

  return { data: summaries, error: null };
}
