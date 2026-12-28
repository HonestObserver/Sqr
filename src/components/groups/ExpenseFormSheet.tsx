'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { formatMinor, formatMinorPlain, parseMinor } from '@/lib/engine/currency';
import type { SplitType } from '@/lib/engine/types';
import { computeFormSplits, rawShareForRow, type SplitFormRow } from '@/lib/expense-form';
import type { SqrSupabaseClient } from '@/lib/supabase/client';
import type { ExpenseRow, ExpenseSplitRow, GroupMemberRow } from '@/lib/supabase/database.types';

const SPLIT_TYPES: { value: SplitType; label: string }[] = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Exact' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'shares', label: 'Shares' },
];

export interface ExpenseFormSheetProps {
  supabase: SqrSupabaseClient;
  groupId: string;
  currency: string;
  members: GroupMemberRow[];
  viewerProfileId: string | null;
  myMemberId: string | null;
  expense?: { row: ExpenseRow; splits: ExpenseSplitRow[] } | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ExpenseFormSheet({
  supabase,
  groupId,
  currency,
  members,
  viewerProfileId,
  myMemberId,
  expense,
  onClose,
  onSaved,
}: ExpenseFormSheetProps) {
  const selectableMembers = members.filter(
    (member) => member.status !== 'left' && member.status !== 'deleted',
  );
  const [title, setTitle] = useState(expense?.row.title ?? '');
  const [amountInput, setAmountInput] = useState(
    expense ? formatMinorPlain(BigInt(expense.row.amount_minor)) : '',
  );
  const [paidBy, setPaidBy] = useState(
    expense?.row.paid_by_member_id ??
      myMemberId ??
      selectableMembers[0]?.id ??
      members[0]?.id ??
      '',
  );
  const [splitType, setSplitType] = useState<SplitType>(
    (expense?.row.split_type as SplitType | undefined) ?? 'equal',
  );
  const [rowsState, setRowsState] = useState<Record<string, SplitFormRow>>(() => {
    const initial: Record<string, SplitFormRow> = {};
    const splitsByMember = new Map(
      (expense?.splits ?? []).map((split) => [split.member_id, split]),
    );
    for (const member of members) {
      const split = splitsByMember.get(member.id);
      let selected = !expense && selectableMembers.some((item) => item.id === member.id);
      let value = '';
      if (expense) {
        selected = Boolean(split);
        if (split) {
          if (expense.row.split_type === 'exact') {
            value = formatMinorPlain(BigInt(split.owed_amount_minor));
          } else if (
            expense.row.split_type === 'percentage' &&
            split.raw_share !== null
          ) {
            value = String(split.raw_share);
          } else if (
            expense.row.split_type === 'shares' &&
            split.raw_share !== null
          ) {
            value = String(Math.trunc(split.raw_share));
          }
        }
      }
      initial[member.id] = { memberId: member.id, selected, value };
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rowsList = useMemo(
    () =>
      members.map(
        (member) =>
          rowsState[member.id] ?? {
            memberId: member.id,
            selected: false,
            value: '',
          },
      ),
    [members, rowsState],
  );

  const amountMinor = parseMinor(amountInput);
  const splitResult =
    amountMinor !== null && amountMinor > 0n
      ? computeFormSplits(amountMinor, splitType, rowsList)
      : null;

  const memberNames = new Map(members.map((member) => [member.id, member.display_name]));

  const updateRow = (memberId: string, patch: Partial<SplitFormRow>) => {
    setRowsState((prev) => ({
      ...prev,
      [memberId]: {
        ...(prev[memberId] ?? { memberId, selected: false, value: '' }),
        ...patch,
      },
    }));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Enter a title.');
      return;
    }
    if (amountMinor === null || amountMinor <= 0n) {
      setError('Enter a valid amount greater than zero (up to 2 decimals).');
      return;
    }
    if (!paidBy) {
      setError('Select who paid.');
      return;
    }
    if (!viewerProfileId) {
      setError('Sign in to save an expense.');
      return;
    }
    if (!splitResult || !splitResult.ok) {
      setError(splitResult && !splitResult.ok ? splitResult.error : 'Check the split values.');
      return;
    }

    setSaving(true);
    try {
      const amountNumber = Number(amountMinor);
      let expenseId: string | null = expense?.row.id ?? null;

      if (expense) {
        const { error: updateError } = await supabase
          .from('expenses')
          .update({
            title: cleanTitle,
            amount_minor: amountNumber,
            base_amount_minor: amountNumber,
            split_type: splitType,
            paid_by_member_id: paidBy,
            updated_at: new Date().toISOString(),
          })
          .eq('id', expense.row.id);
        if (updateError) throw new Error(updateError.message);

        const { error: deleteError } = await supabase
          .from('expense_splits')
          .delete()
          .eq('expense_id', expense.row.id);
        if (deleteError) throw new Error(deleteError.message);
      } else {
        const { data: inserted, error: insertError } = await supabase
          .from('expenses')
          .insert({
            group_id: groupId,
            title: cleanTitle,
            amount_minor: amountNumber,
            currency,
            base_currency: currency,
            exchange_rate: 1,
            base_amount_minor: amountNumber,
            paid_by_member_id: paidBy,
            split_type: splitType,
            created_by: viewerProfileId,
          })
          .select()
          .single();
        if (insertError) throw new Error(insertError.message);
        if (!inserted) throw new Error('Could not create the expense.');
        expenseId = inserted.id;
      }

      if (!expenseId) throw new Error('Missing expense id.');

      const splitRows = splitResult.splits.map((split) => ({
        expense_id: expenseId as string,
        member_id: split.memberId,
        owed_amount_minor: Number(split.owedMinor),
        owed_base_amount_minor: Number(split.owedMinor),
        raw_share: rawShareForRow(splitType, rowsState[split.memberId]?.value ?? ''),
      }));
      const { error: splitsError } = await supabase
        .from('expense_splits')
        .insert(splitRows);
      if (splitsError) throw new Error(splitsError.message);

      onSaved();
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not save the expense.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <button
        type="button"
        aria-label="Close expense sheet"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={expense ? 'Edit expense' : 'Add expense'}
        className="relative flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold text-ink">
            {expense ? 'Edit Expense' : 'Add Expense'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-md border border-line p-1.5 text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="space-y-1.5">
            <label htmlFor="expense-title" className="block text-xs font-medium text-ink-muted">
              Title
            </label>
            <input
              id="expense-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Dinner, cab, groceries…"
              maxLength={120}
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="expense-amount" className="block text-xs font-medium text-ink-muted">
                Amount ({currency})
              </label>
              <input
                id="expense-amount"
                value={amountInput}
                onChange={(event) => setAmountInput(event.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                className="tabular-nums w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="expense-payer" className="block text-xs font-medium text-ink-muted">
                Paid by
              </label>
              <select
                id="expense-payer"
                value={paidBy}
                onChange={(event) => setPaidBy(event.target.value)}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
              >
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.display_name}
                    {member.id === myMemberId ? ' (You)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-muted">Split type</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg border border-line bg-surface-elevated p-1">
              {SPLIT_TYPES.map((item) => {
                const active = splitType === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSplitType(item.value)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      active ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted">
              {splitType === 'equal' && 'Split evenly across selected members. Extra paise go by member id order.'}
              {splitType === 'exact' && 'Enter each member share in ' + currency + '. Totals must match the amount.'}
              {splitType === 'percentage' && 'Enter percentages (up to 2 decimals). Must total 100%.'}
              {splitType === 'shares' && 'Enter whole-number weights. Amount is split in proportion.'}
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-muted">Participants</span>
            <ul className="space-y-1.5">
              {members.map((member) => {
                const row = rowsState[member.id] ?? {
                  memberId: member.id,
                  selected: false,
                  value: '',
                };
                return (
                  <li
                    key={member.id}
                    className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2"
                  >
                    <label className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(event) =>
                          updateRow(member.id, { selected: event.target.checked })
                        }
                        className="h-4 w-4 accent-ink"
                      />
                      <span className="truncate text-sm text-ink">
                        {member.display_name}
                        {member.id === myMemberId ? ' (You)' : ''}
                      </span>
                      {member.status === 'placeholder' ? (
                        <span className="rounded bg-accent-amber/15 px-1.5 py-0.5 text-[10px] font-medium text-accent-amber">
                          Placeholder
                        </span>
                      ) : null}
                    </label>
                    {row.selected && splitType !== 'equal' ? (
                      <input
                        aria-label={
                          splitType === 'exact'
                            ? `${member.display_name} amount`
                            : splitType === 'percentage'
                              ? `${member.display_name} percentage`
                              : `${member.display_name} shares`
                        }
                        value={row.value}
                        onChange={(event) =>
                          updateRow(member.id, { value: event.target.value })
                        }
                        inputMode="decimal"
                        placeholder={
                          splitType === 'exact'
                            ? '0.00'
                            : splitType === 'percentage'
                              ? '0'
                              : '1'
                        }
                        className="tabular-nums w-24 rounded-md border border-line bg-surface px-2 py-1 text-right text-sm text-ink outline-none focus:border-ink"
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          {splitResult ? (
            splitResult.ok ? (
              <div className="rounded-lg border border-line bg-surface-elevated p-3">
                <p className="text-xs font-medium text-ink-muted">Split preview</p>
                <ul className="mt-2 space-y-1">
                  {splitResult.splits.map((split) => (
                    <li
                      key={split.memberId}
                      className="flex items-center justify-between gap-2 text-xs text-ink"
                    >
                      <span>{memberNames.get(split.memberId) ?? 'Unknown'}</span>
                      <span className="tabular-nums font-medium">
                        {formatMinor(split.owedMinor, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-accent-coral">{splitResult.error}</p>
            )
          ) : amountInput.trim().length > 0 ? (
            <p className="text-xs text-accent-coral">
              Enter a valid amount greater than zero (up to 2 decimals).
            </p>
          ) : null}

          {error ? (
            <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {expense ? 'Save changes' : 'Add expense'}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
