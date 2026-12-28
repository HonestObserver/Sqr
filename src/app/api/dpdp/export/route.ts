import { NextResponse } from 'next/server';
import { buildCsv } from '@/lib/compliance/exports/csv';
import { DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * DPDP data export: portable JSON (default) or CSV for the signed-in profile.
 * Row access is limited by RLS; this route only reads data the user can select.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const format = (url.searchParams.get('format') ?? 'json').toLowerCase();

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  }
  const user = userData.user;

  const [profileRes, handlesRes, consentRes, membershipsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('payment_handles').select('*').eq('profile_id', user.id),
    supabase
      .from('consent_logs')
      .select('*')
      .eq('profile_id', user.id)
      .order('accepted_at', { ascending: false }),
    supabase
      .from('group_members')
      .select('id, group_id, display_name, status, joined_at')
      .eq('profile_id', user.id),
  ]);

  if (profileRes.error || handlesRes.error || consentRes.error || membershipsRes.error) {
    return NextResponse.json({ error: 'Could not read your data.' }, { status: 500 });
  }

  const memberships = membershipsRes.data ?? [];
  const groupIds = [...new Set(memberships.map((membership) => membership.group_id))];

  let groups: Array<{
    id: string;
    name: string;
    type: string;
    base_currency: string;
    created_at: string;
  }> = [];
  let expenses: Array<{
    id: string;
    group_id: string;
    title: string;
    amount_minor: number;
    base_currency: string;
    paid_by_member_id: string;
    split_type: string;
    incurred_at: string;
    is_deleted: boolean;
  }> = [];
  let settlements: Array<{
    id: string;
    group_id: string;
    from_member_id: string;
    to_member_id: string;
    amount_minor: number;
    currency: string;
    status: string;
    utr_reference: string | null;
    note: string | null;
    paid_at: string;
    confirmed_at: string | null;
    dispute_reason: string | null;
  }> = [];

  if (groupIds.length > 0) {
    const [groupsRes, expensesRes, settlementsRes] = await Promise.all([
      supabase
        .from('groups')
        .select('id, name, type, base_currency, created_at')
        .in('id', groupIds),
      supabase
        .from('expenses')
        .select(
          'id, group_id, title, amount_minor, base_currency, paid_by_member_id, split_type, incurred_at, is_deleted',
        )
        .in('group_id', groupIds),
      supabase
        .from('settlements')
        .select(
          'id, group_id, from_member_id, to_member_id, amount_minor, currency, status, utr_reference, note, paid_at, confirmed_at, dispute_reason',
        )
        .in('group_id', groupIds),
    ]);
    if (groupsRes.error || expensesRes.error || settlementsRes.error) {
      return NextResponse.json({ error: 'Could not read ledger data.' }, { status: 500 });
    }
    groups = groupsRes.data ?? [];
    expenses = expensesRes.data ?? [];
    settlements = settlementsRes.data ?? [];
  }

  const archive = {
    exported_at: new Date().toISOString(),
    policy_version: DPDP_CONSENT_VERSION,
    account: { id: user.id, email: user.email ?? null },
    profile: profileRes.data ?? null,
    payment_handles: handlesRes.data ?? [],
    consent_logs: consentRes.data ?? [],
    memberships,
    ledger: { groups, expenses, settlements },
  };

  if (format === 'csv') {
    const rows: Array<Array<string | number | boolean | null>> = [
      ['section', 'id', 'group_id', 'label', 'amount_minor', 'currency', 'status', 'timestamp'],
      ...expenses.map((expense) => [
        'expense',
        expense.id,
        expense.group_id,
        expense.title,
        expense.amount_minor,
        expense.base_currency,
        expense.is_deleted ? 'DELETED' : 'ACTIVE',
        expense.incurred_at,
      ]),
      ...settlements.map((settlement) => [
        'settlement',
        settlement.id,
        settlement.group_id,
        `${settlement.from_member_id}->${settlement.to_member_id}`,
        settlement.amount_minor,
        settlement.currency,
        settlement.status,
        settlement.paid_at,
      ]),
      ...(handlesRes.data ?? []).map((handle) => [
        'payment_handle',
        handle.id,
        '',
        `${handle.rail}:${handle.handle_value}`,
        '',
        '',
        handle.is_default ? 'DEFAULT' : 'ACTIVE',
        handle.created_at,
      ]),
      ...(consentRes.data ?? []).map((consent) => [
        'consent',
        consent.id,
        '',
        consent.purpose,
        '',
        '',
        consent.policy_version,
        consent.accepted_at,
      ]),
    ];
    return new NextResponse(buildCsv(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="sqr-data-export.csv"',
      },
    });
  }

  return new NextResponse(JSON.stringify(archive, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="sqr-data-export.json"',
    },
  });
}
