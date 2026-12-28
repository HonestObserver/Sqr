'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Clock, Copy, Loader2, Plus, RefreshCw } from 'lucide-react';
import { useSettlementView, type SettlementViewMode } from '@/hooks/useSettlementView';
import { siteConfig } from '@/lib/config/site';
import { formatMinor } from '@/lib/engine/currency';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  fetchGroupLedger,
  toLedgerExpenses,
  toLedgerMembers,
  toLedgerSettlements,
  type GroupLedgerData,
} from '@/lib/supabase/ledger';
import { useGroupRealtime } from '@/lib/supabase/realtime';
import type { ExpenseRow, ExpenseSplitRow, SettlementRow } from '@/lib/supabase/database.types';
import { SettleUpModal } from '@/components/settle/SettleUpModal';
import { ExpenseFeed } from './ExpenseFeed';
import { ExpenseFormSheet } from './ExpenseFormSheet';
import { MemberChip } from './MemberChip';
import { SettlementModeToggle } from './SettlementModeToggle';

type SheetState =
  | { mode: 'add' }
  | { mode: 'edit'; row: ExpenseRow; splits: ExpenseSplitRow[] }
  | null;

type SettleTarget = {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: bigint;
  retry: SettlementRow | null;
};

export function GroupView({ groupId }: { groupId: string }) {
  const [data, setData] = useState<GroupLedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modeOverride, setModeOverride] = useState<SettlementViewMode | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [settleTarget, setSettleTarget] = useState<SettleTarget | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError(
        'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.',
      );
      setLoading(false);
      return;
    }
    const result = await fetchGroupLedger(supabase, groupId);
    if (result.error || !result.data) {
      setError(result.error ?? 'Group not found.');
      setData(null);
    } else {
      setData(result.data);
      setError(null);
    }
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  useGroupRealtime(groupId, () => {
    void load();
  });

  const ledgerMembers = useMemo(
    () => toLedgerMembers(data?.members ?? []),
    [data?.members],
  );
  const ledgerExpenses = useMemo(
    () => toLedgerExpenses(data?.expenses ?? [], data?.splits ?? []),
    [data?.expenses, data?.splits],
  );
  const ledgerSettlements = useMemo(
    () => toLedgerSettlements(data?.settlements ?? []),
    [data?.settlements],
  );

  const effectiveMode: SettlementViewMode =
    modeOverride ?? (data?.group.default_settlement_mode as SettlementViewMode | undefined) ?? 'simplified';

  const view = useSettlementView(
    effectiveMode,
    ledgerMembers,
    ledgerExpenses,
    ledgerSettlements,
  );

  const memberNames = useMemo(
    () => new Map((data?.members ?? []).map((member) => [member.id, member.display_name])),
    [data?.members],
  );

  // Sum of PENDING_CONFIRMATION settlements per payer->payee pair (non-authoritative).
  const pendingByPair = useMemo(() => {
    const map = new Map<string, bigint>();
    for (const settlement of data?.settlements ?? []) {
      if (settlement.status !== 'PENDING_CONFIRMATION') continue;
      const key = `${settlement.from_member_id}:${settlement.to_member_id}`;
      map.set(key, (map.get(key) ?? 0n) + BigInt(settlement.base_amount_minor));
    }
    return map;
  }, [data?.settlements]);

  const handleCopyInvite = async () => {
    if (!data) return;
    const link = `${siteConfig.url}/join/${data.group.invite_code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(`Could not copy. Invite link: ${link}`);
    }
  };

  const handleDeleteExpense = async (expense: ExpenseRow) => {
    if (!window.confirm(`Delete "${expense.title}" from the ledger?`)) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { error: deleteError } = await supabase
      .from('expenses')
      .update({ is_deleted: true })
      .eq('id', expense.id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    await load();
  };

  const handleResolve = async (settlementId: string, action: 'confirm' | 'dispute') => {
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
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading group…
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <p className="text-sm font-medium text-ink">Could not open this group</p>
        <p className="mt-2 text-xs text-ink-muted">{error ?? 'Group not found.'}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-canvas"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const hasConfirmedSettlements = data.settlements.some(
    (settlement) => settlement.status === 'CONFIRMED',
  );
  const supabase = getSupabaseBrowserClient();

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
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
              {data.group.name}
            </h1>
            <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              {data.group.type === 'direct' ? '1-on-1' : 'Group'}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Toggling Simplified or Pairwise only changes the view. It never changes stored rows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyInvite}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-accent-emerald" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Invite link copied' : `Invite · ${data.group.invite_code}`}
          </button>
          <button
            type="button"
            disabled={!supabase || data.members.length === 0}
            onClick={() => setSheet({ mode: 'add' })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add expense
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {data.members.map((member) => (
          <MemberChip
            key={member.id}
            member={member}
            isYou={member.id === data.myMemberId}
          />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Expenses &amp; Settlements</h2>
            <span className="tabular-nums text-xs text-ink-muted">
              {data.expenses.length + data.settlements.length} items
            </span>
          </div>
          <ExpenseFeed
            data={data}
            busyId={busyId}
            onEdit={(row, splits) => setSheet({ mode: 'edit', row, splits })}
            onDelete={(expense) => {
              void handleDeleteExpense(expense);
            }}
            onResolve={(id, action) => {
              void handleResolve(id, action);
            }}
            onRetry={(settlement) => {
              setSettleTarget({
                fromMemberId: settlement.from_member_id,
                toMemberId: settlement.to_member_id,
                amountMinor: BigInt(settlement.base_amount_minor),
                retry: settlement,
              });
            }}
          />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <section className="rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Suggested transfers</h2>
              <SettlementModeToggle mode={effectiveMode} onChange={setModeOverride} />
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              Simplified: {view.simplifiedTransfers.length} transfers vs.{' '}
              {view.pairwiseTransfers.length} direct
            </p>
            {effectiveMode === 'pairwise' && hasConfirmedSettlements ? (
              <p className="mt-1 text-[11px] text-accent-amber">
                Includes cross-settled transfers from Simplified mode.
              </p>
            ) : null}

            {view.transfers.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-ink-muted">
                All settled up. No transfers needed.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {view.transfers.map((edge) => {
                  const pairKey = `${edge.fromMemberId}:${edge.toMemberId}`;
                  const pendingMinor = pendingByPair.get(pairKey) ?? 0n;
                  const payeeMember =
                    data.members.find((member) => member.id === edge.toMemberId) ?? null;
                  const canPay = Boolean(
                    supabase && data.myMemberId && edge.fromMemberId === data.myMemberId,
                  );
                  const payeeDeleted = payeeMember?.status === 'deleted';
                  return (
                    <li
                      key={`${edge.fromMemberId}:${edge.toMemberId}:${edge.amountMinor}`}
                      className="rounded-lg border border-line bg-canvas px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-xs text-ink">
                          {memberNames.get(edge.fromMemberId) ?? 'Unknown'}{' '}
                          <span className="text-ink-muted">→</span>{' '}
                          {memberNames.get(edge.toMemberId) ?? 'Unknown'}
                        </span>
                        <span className="tabular-nums shrink-0 text-xs font-semibold text-ink">
                          {formatMinor(edge.amountMinor, data.group.base_currency)}
                        </span>
                      </div>
                      {pendingMinor > 0n ? (
                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent-amber/15 px-2 py-0.5 text-[11px] font-medium text-accent-amber">
                          <Clock className="h-3 w-3" />
                          {formatMinor(pendingMinor, data.group.base_currency)} pending confirmation
                        </span>
                      ) : null}
                      {canPay && !payeeDeleted ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSettleTarget({
                              fromMemberId: edge.fromMemberId,
                              toMemberId: edge.toMemberId,
                              amountMinor: edge.amountMinor,
                              retry: null,
                            });
                          }}
                          className="mt-2 w-full rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90"
                        >
                          Settle up
                        </button>
                      ) : null}
                      {canPay && payeeDeleted ? (
                        <p className="mt-2 text-[11px] text-ink-muted">
                          Deleted member. A group admin must settle this archival balance.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold text-ink">Net balances</h2>
            <ul className="mt-3 space-y-2">
              {data.members.map((member) => {
                const net = view.netBalances[member.id] ?? 0n;
                const netClass =
                  net > 0n
                    ? 'text-accent-emerald'
                    : net < 0n
                      ? 'text-accent-amber'
                      : 'text-ink-muted';
                return (
                  <li key={member.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-ink">
                      {member.display_name}
                      {member.id === data.myMemberId ? ' (You)' : ''}
                    </span>
                    <span className={`tabular-nums shrink-0 font-medium ${netClass}`}>
                      {net === 0n
                        ? 'Settled'
                        : net > 0n
                          ? `+${formatMinor(net, data.group.base_currency)}`
                          : formatMinor(net, data.group.base_currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>

      {settleTarget && supabase && data.myMemberId ? (
        <SettleUpModal
          key={`${settleTarget.fromMemberId}:${settleTarget.toMemberId}:${settleTarget.retry?.id ?? 'new'}`}
          supabase={supabase}
          groupId={data.group.id}
          groupName={data.group.name}
          inviteCode={data.group.invite_code}
          currency={data.group.base_currency}
          requireUtr={data.requireUtr}
          members={data.members}
          paymentHandles={data.paymentHandles}
          myMemberId={data.myMemberId}
          fromMemberId={settleTarget.fromMemberId}
          toMemberId={settleTarget.toMemberId}
          initialAmountMinor={settleTarget.amountMinor}
          pendingMinor={
            pendingByPair.get(
              `${settleTarget.fromMemberId}:${settleTarget.toMemberId}`,
            ) ?? 0n
          }
          retry={settleTarget.retry}
          onClose={() => setSettleTarget(null)}
          onDone={() => {
            void load();
          }}
        />
      ) : null}

      {sheet && supabase ? (
        <ExpenseFormSheet
          key={
            sheet.mode === 'edit'
              ? `edit:${sheet.row.id}`
              : `add:${data.group.id}`
          }
          supabase={supabase}
          groupId={data.group.id}
          currency={data.group.base_currency}
          members={data.members}
          viewerProfileId={data.viewerProfileId}
          myMemberId={data.myMemberId}
          expense={sheet.mode === 'edit' ? { row: sheet.row, splits: sheet.splits } : null}
          onClose={() => setSheet(null)}
          onSaved={() => {
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
