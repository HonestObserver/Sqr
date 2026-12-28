'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Loader2, Plus, RefreshCw } from 'lucide-react';
import { formatMinor } from '@/lib/engine/currency';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  fetchDashboardGroups,
  type DashboardGroupSummary,
} from '@/lib/supabase/ledger';
import { useGlobalRealtime } from '@/lib/supabase/realtime';
import type { SettlementRow } from '@/lib/supabase/database.types';
import { BalanceSummaryCard } from './BalanceSummaryCard';
import { CreateGroupModal } from './CreateGroupModal';
import { JoinGroupForm } from './JoinGroupForm';

export function DashboardView() {
  const [summaries, setSummaries] = useState<DashboardGroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [unconfigured, setUnconfigured] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setUnconfigured(true);
      setLoading(false);
      return;
    }
    setUnconfigured(false);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setNeedsAuth(true);
      setSummaries([]);
      setLoading(false);
      return;
    }
    setNeedsAuth(false);
    const result = await fetchDashboardGroups(supabase, userData.user.id);
    if (result.error) {
      setError(result.error);
    } else {
      setSummaries(result.data);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
        void load();
      }
    });
    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [load]);

  useGlobalRealtime(!unconfigured && !needsAuth, () => {
    void load();
  });

  const totals = useMemo(() => {
    let owe = 0n;
    let owed = 0n;
    for (const summary of summaries) {
      if (summary.myNetMinor < 0n) owe += -summary.myNetMinor;
      else owed += summary.myNetMinor;
    }
    const pending: Array<{
      settlement: SettlementRow;
      summary: DashboardGroupSummary;
    }> = [];
    for (const summary of summaries) {
      for (const settlement of summary.pendingIncoming) {
        pending.push({ settlement, summary });
      }
    }
    pending.sort((a, b) =>
      a.settlement.paid_at < b.settlement.paid_at
        ? 1
        : a.settlement.paid_at > b.settlement.paid_at
          ? -1
          : 0,
    );
    return { owe, owed, pending };
  }, [summaries]);

  const resolve = useCallback(
    async (settlementId: string, action: 'confirm' | 'dispute') => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      let reason: string | null = null;
      if (action === 'dispute') {
        const input = window.prompt('Reason for dispute (optional)');
        if (input === null) return;
        reason = input;
      }
      setBusyId(settlementId);
      setError(null);
      const { error: rpcError } = await supabase.rpc('resolve_settlement', {
        p_id: settlementId,
        p_action: action,
        p_reason: reason,
      });
      setBusyId(null);
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      await load();
    },
    [load],
  );

  const currency =
    summaries[0]?.group.base_currency ?? 'INR';
  const canAct = !loading && !unconfigured && !needsAuth;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">Dashboard</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Total position across all groups and 1-on-1s.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAct ? (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              Create group
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-ink-muted">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading your ledger…
        </div>
      ) : unconfigured ? (
        <div className="rounded-xl border border-line bg-surface p-6">
          <p className="text-sm font-semibold text-ink">Supabase is not configured</p>
          <p className="mt-2 text-sm text-ink-muted">
            Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to
            <code className="mx-1 rounded bg-surface-elevated px-1.5 py-0.5 text-xs">.env.local</code>
            and start the local stack with the Supabase CLI.
          </p>
        </div>
      ) : needsAuth ? (
        <div className="rounded-xl border border-line bg-surface p-6">
          <p className="text-sm font-semibold text-ink">Sign in to view your dashboard</p>
          <p className="mt-2 text-sm text-ink-muted">
            Sqr needs an active session to load your groups and pending payment confirmations.
          </p>
          <Link
            href="/login?next=%2Fdashboard"
            className="mt-4 inline-flex rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <>
          {error ? (
            <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
              {error}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <BalanceSummaryCard
              title="You Owe"
              subtitle="Open balances you need to pay across all groups."
              amountMinor={totals.owe}
              currency={currency}
              tone="owe"
            />
            <BalanceSummaryCard
              title="You Are Owed"
              subtitle="Confirmed balances others owe you."
              amountMinor={totals.owed}
              currency={currency}
              tone="owed"
            />
          </div>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Needs your confirmation</h2>
              <span className="tabular-nums text-xs text-ink-muted">
                {totals.pending.length} pending
              </span>
            </div>
            {totals.pending.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-5 text-sm text-ink-muted">
                No incoming payments are waiting for your confirmation.
              </div>
            ) : (
              <ul className="space-y-2">
                {totals.pending.map(({ settlement, summary }) => {
                  const fromName =
                    summary.members.find(
                      (member) => member.id === settlement.from_member_id,
                    )?.display_name ?? 'A member';
                  return (
                    <li
                      key={settlement.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent-amber/40 bg-accent-amber/[0.04] p-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-ink">
                          <span className="font-semibold">{fromName}</span> marked{' '}
                          <span className="tabular-nums font-semibold">
                            {formatMinor(
                              BigInt(settlement.base_amount_minor),
                              settlement.currency,
                            )}
                          </span>{' '}
                          paid
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {summary.group.name}
                          {settlement.utr_reference
                            ? ` · UTR ${settlement.utr_reference}`
                            : ''}
                          {settlement.note ? ` · ${settlement.note}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === settlement.id}
                          onClick={() => {
                            void resolve(settlement.id, 'confirm');
                          }}
                          className="rounded-lg bg-accent-emerald px-3 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={busyId === settlement.id}
                          onClick={() => {
                            void resolve(settlement.id, 'dispute');
                          }}
                          className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent-coral/50 hover:text-accent-coral disabled:opacity-50"
                        >
                          Dispute
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">Groups &amp; 1-on-1s</h2>
                <span className="tabular-nums text-xs text-ink-muted">
                  {summaries.length} total
                </span>
              </div>
              {summaries.length > 0 ? <JoinGroupForm compact /> : null}
            </div>
            {summaries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-surface p-6">
                <div className="mx-auto max-w-md space-y-4 text-center">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-ink">No groups yet</p>
                    <p className="text-xs text-ink-muted">
                      Create a personal group or join an existing one with an invite code to start splitting.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create group
                    </button>
                  </div>
                  <div className="border-t border-line pt-4 text-left">
                    <p className="mb-2 text-center text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                      Or join with invite code
                    </p>
                    <JoinGroupForm />
                  </div>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {summaries.map((summary) => {
                  const net = summary.myNetMinor;
                  const pillClass =
                    net > 0n
                      ? 'bg-accent-emerald/15 text-accent-emerald'
                      : net < 0n
                        ? 'bg-accent-amber/15 text-accent-amber'
                        : 'bg-surface-elevated text-ink-muted';
                  const pillText =
                    net === 0n
                      ? 'Settled'
                      : net > 0n
                        ? `+${formatMinor(net, summary.group.base_currency)}`
                        : formatMinor(net, summary.group.base_currency);
                  return (
                    <li key={summary.group.id}>
                      <Link
                        href={`/groups/${summary.group.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-elevated"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-elevated text-xs font-semibold text-ink">
                            {summary.group.name.trim().charAt(0).toUpperCase() || '?'}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {summary.group.name}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {summary.group.type === 'direct' ? '1-on-1' : 'Group'} ·{' '}
                              {summary.members.length}{' '}
                              {summary.members.length === 1 ? 'member' : 'members'}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`tabular-nums rounded-full px-2.5 py-1 text-xs font-medium ${pillClass}`}
                          >
                            {pillText}
                          </span>
                          <ChevronRight className="h-4 w-4 text-ink-muted" />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      {createOpen && canAct ? (
        <CreateGroupModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
