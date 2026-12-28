'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { formatMinor } from '@/lib/engine/currency';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type {
  AuditLogRow,
  ExpenseRow,
  GroupRow,
  OrganizationMemberRow,
  OrganizationRow,
  SettlementRow,
} from '@/lib/supabase/database.types';
import { AuditLogTable } from './AuditLogTable';
import { ExportMenu } from './ExportMenu';
import { RoleBadge } from './RoleBadge';

type OrgWorkspaceData = {
  org: OrganizationRow;
  role: OrganizationMemberRow['role'];
  groups: GroupRow[];
  expenses: ExpenseRow[];
  settlements: SettlementRow[];
  auditLogs: AuditLogRow[];
};

const ALLOWED_ROLES = new Set(['owner', 'admin', 'treasurer', 'auditor']);
const LEDGER_ROLES = new Set(['owner', 'admin', 'treasurer']);

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function OrgWorkspaceView({ slug }: { slug: string }) {
  const [data, setData] = useState<OrgWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'ledger' | 'audit'>('ledger');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setData(null);
      setError('Sign in to open an organization workspace.');
      setLoading(false);
      return;
    }

    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (orgError || !org) {
      setData(null);
      setError(orgError?.message ?? 'Organization not found.');
      setLoading(false);
      return;
    }

    const { data: membership, error: membershipError } = await supabase
      .from('organization_members')
      .select('*')
      .eq('org_id', org.id)
      .eq('profile_id', userData.user.id)
      .maybeSingle();
    if (membershipError || !membership || !ALLOWED_ROLES.has(membership.role)) {
      setData(null);
      setError('Your role does not have access to this workspace.');
      setLoading(false);
      return;
    }

    const { data: groups, error: groupsError } = await supabase
      .from('groups')
      .select('*')
      .eq('org_id', org.id)
      .order('name');
    if (groupsError) {
      setError(groupsError.message);
      setLoading(false);
      return;
    }
    const groupList = groups ?? [];
    const groupIds = groupList.map((group) => group.id);

    let expenses: ExpenseRow[] = [];
    let settlements: SettlementRow[] = [];
    if (groupIds.length > 0) {
      const [expensesRes, settlementsRes] = await Promise.all([
        supabase
          .from('expenses')
          .select('*')
          .in('group_id', groupIds)
          .eq('is_deleted', false)
          .order('incurred_at', { ascending: false }),
        supabase
          .from('settlements')
          .select('*')
          .in('group_id', groupIds)
          .order('paid_at', { ascending: false }),
      ]);
      if (expensesRes.error || settlementsRes.error) {
        setError(expensesRes.error?.message ?? settlementsRes.error?.message ?? 'Ledger load failed.');
      } else {
        expenses = expensesRes.data ?? [];
        settlements = settlementsRes.data ?? [];
      }
    }

    const { data: auditLogs, error: auditError } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false })
      .limit(200);
    if (auditError) {
      setError(auditError.message);
    }

    setData({
      org,
      role: membership.role,
      groups: groupList,
      expenses,
      settlements,
      auditLogs: auditLogs ?? [],
    });
    setLoading(false);
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!data) return { expenses: [] as ExpenseRow[], settlements: [] as SettlementRow[] };
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59`).getTime() : null;
    const inRange = (iso: string) => {
      const ms = new Date(iso).getTime();
      if (Number.isNaN(ms)) return true;
      if (fromMs !== null && ms < fromMs) return false;
      if (toMs !== null && ms > toMs) return false;
      return true;
    };
    return {
      expenses: data.expenses.filter((expense) => inRange(expense.incurred_at)),
      settlements: data.settlements.filter((settlement) => inRange(settlement.paid_at)),
    };
  }, [data, fromDate, toDate]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading workspace…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <p className="text-sm font-semibold text-ink">Workspace unavailable</p>
        <p className="mt-2 text-xs text-ink-muted">{error ?? 'Organization not found.'}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-canvas"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  const { org, role, groups, auditLogs } = data;
  const canResolve = LEDGER_ROLES.has(role);
  const groupNames = new Map(groups.map((group) => [group.id, group.name]));

  type LedgerRow =
    | { kind: 'expense'; at: string; expense: ExpenseRow }
    | { kind: 'settlement'; at: string; settlement: SettlementRow };

  const ledgerRows: LedgerRow[] = [
    ...filtered.expenses.map((expense) => ({
      kind: 'expense' as const,
      at: expense.incurred_at,
      expense,
    })),
    ...filtered.settlements.map((settlement) => ({
      kind: 'settlement' as const,
      at: settlement.paid_at,
      settlement,
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">{org.name}</h1>
            <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium capitalize text-ink-muted">
              {org.plan} plan
            </span>
            <RoleBadge role={role} />
            {org.require_utr ? (
              <span className="rounded-full bg-accent-amber/15 px-2 py-0.5 text-[11px] font-medium text-accent-amber">
                UTR required
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {groups.length} {groups.length === 1 ? 'group' : 'groups'}
            {org.gstin ? ` · GSTIN ${org.gstin}` : ''}
            {canResolve
              ? ' · Treasurer view: full ledger and exports.'
              : ' · Auditor view: read-only ledger and audit trail.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <ExportMenu
            data={{
              orgName: org.name,
              groups,
              expenses: filtered.expenses,
              settlements: filtered.settlements,
            }}
          />
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface-elevated p-1">
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'ledger' ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Ledger
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === 'audit' ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Audit log ({auditLogs.length})
          </button>
        </div>

        {tab === 'ledger' ? (
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="org-from" className="block text-[11px] text-ink-muted">
                From
              </label>
              <input
                id="org-from"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink outline-none focus:border-ink"
              />
            </div>
            <div>
              <label htmlFor="org-to" className="block text-[11px] text-ink-muted">
                To
              </label>
              <input
                id="org-to"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-ink outline-none focus:border-ink"
              />
            </div>
            {(fromDate || toDate) ? (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-muted hover:text-ink"
              >
                Clear
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {tab === 'ledger' ? (
        ledgerRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center text-sm text-ink-muted">
            No ledger entries in this range.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead className="border-b border-line text-[11px] uppercase tracking-wide text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Type</th>
                  <th className="px-4 py-2.5 font-medium">Group</th>
                  <th className="px-4 py-2.5 font-medium">Detail</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ledgerRows.map((row) => {
                  if (row.kind === 'expense') {
                    const { expense } = row;
                    return (
                      <tr key={`expense:${expense.id}`}>
                        <td className="whitespace-nowrap px-4 py-2.5 text-ink-muted">
                          {formatDate(expense.incurred_at)}
                        </td>
                        <td className="px-4 py-2.5 text-ink-muted">Expense</td>
                        <td className="px-4 py-2.5 text-ink-muted">
                          {groupNames.get(expense.group_id) ?? '—'}
                        </td>
                        <td className="max-w-[240px] truncate px-4 py-2.5 text-ink">
                          {expense.title}{' '}
                          <span className="text-ink-muted">· {expense.split_type}</span>
                        </td>
                        <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-right font-medium text-ink">
                          {formatMinor(BigInt(expense.base_amount_minor), expense.base_currency)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-full bg-surface-elevated px-2 py-0.5 text-[11px] text-ink-muted">
                            Recorded
                          </span>
                        </td>
                      </tr>
                    );
                  }
                  const { settlement } = row;
                  const statusStyles: Record<string, string> = {
                    PENDING_CONFIRMATION: 'bg-accent-amber/15 text-accent-amber',
                    CONFIRMED: 'bg-accent-emerald/15 text-accent-emerald',
                    DISPUTED: 'bg-accent-coral/15 text-accent-coral',
                    CANCELLED: 'bg-surface-elevated text-ink-muted',
                  };
                  const missingUtr =
                    org.require_utr && settlement.status !== 'CANCELLED' && !settlement.utr_reference;
                  return (
                    <tr key={`settlement:${settlement.id}`}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-muted">
                        {formatDate(settlement.paid_at)}
                      </td>
                      <td className="px-4 py-2.5 text-ink-muted">Settlement</td>
                      <td className="px-4 py-2.5 text-ink-muted">
                        {groupNames.get(settlement.group_id) ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-ink">
                        {settlement.utr_reference
                          ? `UTR ${settlement.utr_reference}`
                          : 'No UTR'}
                        {settlement.note ? (
                          <span className="text-ink-muted"> · {settlement.note}</span>
                        ) : null}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-2.5 text-right font-medium text-ink">
                        {formatMinor(BigInt(settlement.base_amount_minor), settlement.currency)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              statusStyles[settlement.status] ?? ''
                            }`}
                          >
                            {settlement.status.replace(/_/g, ' ').toLowerCase()}
                          </span>
                          {missingUtr ? (
                            <span className="rounded-full bg-accent-coral/15 px-2 py-0.5 text-[11px] font-medium text-accent-coral">
                              Missing UTR
                            </span>
                          ) : org.require_utr && settlement.utr_reference ? (
                            <span className="rounded-full bg-accent-emerald/15 px-2 py-0.5 text-[11px] font-medium text-accent-emerald">
                              UTR ok
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <AuditLogTable logs={auditLogs} groups={groups} />
      )}
    </div>
  );
}
