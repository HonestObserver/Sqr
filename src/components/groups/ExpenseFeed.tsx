'use client';

import { Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { formatMinor } from '@/lib/engine/currency';
import type { GroupLedgerData } from '@/lib/supabase/ledger';
import type { ExpenseRow, ExpenseSplitRow, SettlementRow } from '@/lib/supabase/database.types';

type FeedItem =
  | { kind: 'expense'; at: string; expense: ExpenseRow }
  | { kind: 'settlement'; at: string; settlement: SettlementRow };

const SPLIT_LABELS: Record<string, string> = {
  equal: 'Equal',
  exact: 'Exact',
  percentage: 'Percentage',
  shares: 'Shares',
};

const STATUS_STYLES: Record<string, string> = {
  PENDING_CONFIRMATION: 'bg-accent-amber/15 text-accent-amber',
  CONFIRMED: 'bg-accent-emerald/15 text-accent-emerald',
  DISPUTED: 'bg-accent-coral/15 text-accent-coral',
  CANCELLED: 'bg-surface-elevated text-ink-muted',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING_CONFIRMATION: 'Pending confirmation',
  CONFIRMED: 'Confirmed',
  DISPUTED: 'Disputed',
  CANCELLED: 'Cancelled',
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function ExpenseFeed({
  data,
  busyId,
  onEdit,
  onDelete,
  onResolve,
  onRetry,
}: {
  data: GroupLedgerData;
  busyId: string | null;
  onEdit: (expense: ExpenseRow, splits: ExpenseSplitRow[]) => void;
  onDelete: (expense: ExpenseRow) => void;
  onResolve: (settlementId: string, action: 'confirm' | 'dispute') => void;
  onRetry: (settlement: SettlementRow) => void;
}) {
  const memberNames = new Map(data.members.map((member) => [member.id, member.display_name]));
  const splitsByExpense = new Map<string, ExpenseSplitRow[]>();
  for (const split of data.splits) {
    const list = splitsByExpense.get(split.expense_id);
    if (list) list.push(split);
    else splitsByExpense.set(split.expense_id, [split]);
  }

  const items: FeedItem[] = [
    ...data.expenses.map((expense) => ({
      kind: 'expense' as const,
      at: expense.incurred_at,
      expense,
    })),
    ...data.settlements.map((settlement) => ({
      kind: 'settlement' as const,
      at: settlement.paid_at,
      settlement,
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center text-sm text-ink-muted">
        No expenses or settlements yet. Add the first expense to start the ledger.
      </div>
    );
  }

  return (
    <ul className="space-y-2.5">
      {items.map((item) => {
        if (item.kind === 'expense') {
          const { expense } = item;
          const canManage =
            expense.created_by === data.viewerProfileId || data.isAdmin;
          return (
            <li
              key={`expense:${expense.id}`}
              className="rounded-xl border border-line bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{expense.title}</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {memberNames.get(expense.paid_by_member_id) ?? 'Unknown'} paid{' '}
                    <span className="tabular-nums">
                      {formatMinor(BigInt(expense.base_amount_minor), expense.base_currency)}
                    </span>{' '}
                    · {SPLIT_LABELS[expense.split_type] ?? expense.split_type} split ·{' '}
                    {formatDate(expense.incurred_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {canManage ? (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit ${expense.title}`}
                        onClick={() =>
                          onEdit(expense, splitsByExpense.get(expense.id) ?? [])
                        }
                        className="rounded-md border border-line p-1.5 text-ink-muted transition-colors hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${expense.title}`}
                        onClick={() => onDelete(expense)}
                        className="rounded-md border border-line p-1.5 text-ink-muted transition-colors hover:text-accent-coral"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
              <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
                {(splitsByExpense.get(expense.id) ?? []).map((split) => (
                  <li key={split.id} className="tabular-nums">
                    {memberNames.get(split.member_id) ?? 'Unknown'}:{' '}
                    {formatMinor(BigInt(split.owed_base_amount_minor), expense.base_currency)}
                  </li>
                ))}
              </ul>
            </li>
          );
        }

        const { settlement } = item;
        const canResolve =
          settlement.status === 'PENDING_CONFIRMATION' &&
          (settlement.to_member_id === data.myMemberId || data.canResolveSettlements);
        const canRetry =
          settlement.status === 'DISPUTED' &&
          settlement.from_member_id === data.myMemberId;
        const pending = settlement.status === 'PENDING_CONFIRMATION';
        const disputed = settlement.status === 'DISPUTED';
        return (
          <li
            key={`settlement:${settlement.id}`}
            className={`rounded-xl border p-4 ${
              pending
                ? 'border-accent-amber/40 bg-accent-amber/[0.04]'
                : disputed
                  ? 'border-accent-coral/40 bg-accent-coral/[0.03]'
                  : 'border-line bg-surface'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {memberNames.get(settlement.from_member_id) ?? 'Unknown'} →{' '}
                  {memberNames.get(settlement.to_member_id) ?? 'Unknown'}
                </p>
                <p className="tabular-nums mt-1 text-xs text-ink-muted">
                  {formatMinor(BigInt(settlement.base_amount_minor), settlement.currency)} ·{' '}
                  {formatDate(settlement.paid_at)}
                  {settlement.utr_reference ? ` · UTR ${settlement.utr_reference}` : ''}
                </p>
                {settlement.note ? (
                  <p className="mt-1 text-xs text-ink-muted">{settlement.note}</p>
                ) : null}
                {settlement.dispute_reason ? (
                  <p className="mt-1 text-xs text-accent-coral">
                    Dispute reason: {settlement.dispute_reason}
                  </p>
                ) : null}
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  STATUS_STYLES[settlement.status] ?? ''
                }`}
              >
                {STATUS_LABELS[settlement.status] ?? settlement.status}
              </span>
            </div>
            {canResolve ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === settlement.id}
                  onClick={() => onResolve(settlement.id, 'confirm')}
                  className="rounded-lg bg-accent-emerald px-3 py-1.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  Confirm received
                </button>
                <button
                  type="button"
                  disabled={busyId === settlement.id}
                  onClick={() => onResolve(settlement.id, 'dispute')}
                  className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent-coral/50 hover:text-accent-coral disabled:opacity-50"
                >
                  Dispute
                </button>
              </div>
            ) : null}
            {canRetry ? (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => onRetry(settlement)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry / resubmit payment
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
