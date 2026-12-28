'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Link2,
  Loader2,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';
import { useDevicePlatform } from '@/hooks/useDevicePlatform';
import { siteConfig } from '@/lib/config/site';
import { formatMinor, formatMinorPlain, parseMinor } from '@/lib/engine/currency';
import { upiRailAdapter, validateUtr } from '@/lib/rails/upi';
import type { SqrSupabaseClient } from '@/lib/supabase/client';
import type {
  GroupMemberRow,
  PaymentHandleRow,
  SettlementRow,
} from '@/lib/supabase/database.types';
import { CopyFallbackBar } from './CopyFallbackBar';
import { UpiQrCard } from './UpiQrCard';
import { UtrInput } from './UtrInput';

export interface SettleUpModalProps {
  supabase: SqrSupabaseClient;
  groupId: string;
  groupName: string;
  inviteCode: string;
  currency: string;
  requireUtr: boolean;
  members: GroupMemberRow[];
  paymentHandles: PaymentHandleRow[];
  myMemberId: string;
  fromMemberId: string;
  toMemberId: string;
  initialAmountMinor: bigint;
  /** Sum of PENDING_CONFIRMATION settlements already recorded for this pair. */
  pendingMinor: bigint;
  /** Set when retrying a DISPUTED settlement (prefills amount, UTR, note). */
  retry?: SettlementRow | null;
  onClose: () => void;
  onDone: () => void;
}

export function SettleUpModal({
  supabase,
  groupId,
  groupName,
  inviteCode,
  currency,
  requireUtr,
  members,
  paymentHandles,
  myMemberId,
  fromMemberId,
  toMemberId,
  initialAmountMinor,
  pendingMinor,
  retry = null,
  onClose,
  onDone,
}: SettleUpModalProps) {
  const platform = useDevicePlatform();
  const payer = members.find((member) => member.id === fromMemberId) ?? null;
  const payee = members.find((member) => member.id === toMemberId) ?? null;

  const [amountInput, setAmountInput] = useState(
    formatMinorPlain(retry ? BigInt(retry.amount_minor) : initialAmountMinor),
  );
  const [showQr, setShowQr] = useState(false);
  const [step, setStep] = useState<'pay' | 'verify'>('pay');
  const [utr, setUtr] = useState(retry?.utr_reference ?? '');
  const [note, setNote] = useState(retry?.note ?? '');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const payeeHandle = useMemo(() => {
    if (!payee?.profile_id) return null;
    const candidates = paymentHandles.filter(
      (handle) => handle.profile_id === payee.profile_id && handle.rail === 'upi',
    );
    const preferred = candidates.find((handle) => handle.is_default) ?? candidates[0];
    const value = preferred?.handle_value?.trim() ?? '';
    return upiRailAdapter.validateHandle(value) ? value : null;
  }, [payee?.profile_id, paymentHandles]);

  const amountMinor = parseMinor(amountInput);
  const amountValid = amountMinor !== null && amountMinor > 0n;
  const payableMinor = amountValid ? amountMinor : 0n;

  const payeeName = payee?.display_name ?? 'Unknown member';
  const payerName = payer?.display_name ?? 'Unknown member';
  const payeeDeleted = payee?.status === 'deleted';

  const intentInput = useMemo(
    () => ({
      handle: payeeHandle ?? '',
      recipientName: payeeName,
      amountMinor: payableMinor,
      currency,
      note: groupName,
    }),
    [payeeHandle, payeeName, payableMinor, currency, groupName],
  );

  const deepLink =
    payeeHandle && amountValid ? upiRailAdapter.buildDeepLink(intentInput) : null;
  const qrPayload =
    payeeHandle && amountValid ? upiRailAdapter.buildQrPayload(intentInput) : null;
  const amountFormatted = amountValid ? formatMinor(payableMinor, currency) : '';

  const inviteLink = `${siteConfig.url}/join/${inviteCode}`;

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 1800);
    } catch {
      setError(`Could not copy. Invite link: ${inviteLink}`);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!amountValid || amountMinor === null) {
      setError('Enter a valid amount greater than zero (up to 2 decimals).');
      return;
    }
    if (fromMemberId !== myMemberId) {
      setError('Only the payer can mark this payment.');
      return;
    }
    const cleanUtr = utr.trim();
    if (requireUtr && cleanUtr.length === 0) {
      setError('UTR is required for this organization group.');
      return;
    }
    if (cleanUtr.length > 0 && !validateUtr(cleanUtr)) {
      setError('UTR must be exactly 12 numeric digits.');
      return;
    }
    if (pendingMinor > 0n) {
      const proceed = window.confirm(
        `${formatMinor(pendingMinor, currency)} is already pending confirmation for this payment. Submit another payment anyway?`,
      );
      if (!proceed) return;
    }

    setSaving(true);
    try {
      const { error: rpcError } = await supabase.rpc('mark_settlement_paid', {
        p_group_id: groupId,
        p_from_member_id: fromMemberId,
        p_to_member_id: toMemberId,
        p_amount_minor: Number(amountMinor),
        p_currency: currency,
        p_base_amount_minor: Number(amountMinor),
        p_rail: 'upi',
        p_utr_reference: cleanUtr.length > 0 ? cleanUtr : null,
        p_note: note.trim().length > 0 ? note.trim() : null,
      });
      if (rpcError) throw new Error(rpcError.message);
      onDone();
      onClose();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not save the settlement.',
      );
    } finally {
      setSaving(false);
    }
  }

  const warningBlock = (
    <>
      {retry ? (
        <div className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
          Previous payment was disputed
          {retry.dispute_reason ? `: ${retry.dispute_reason}` : '.'} Resubmitting records a
          new pending payment.
        </div>
      ) : null}
      {pendingMinor > 0n ? (
        <div className="flex items-start gap-2 rounded-lg border border-accent-amber/40 bg-accent-amber/10 px-3 py-2 text-xs text-accent-amber">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {formatMinor(pendingMinor, currency)} is already pending confirmation for this
            payment. Paying again may double-pay.
          </span>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close settle up"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settle up"
        className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">Settle up</p>
            <h2 className="mt-0.5 truncate text-base font-semibold text-ink">
              {payerName}
              {payer?.id === myMemberId ? ' (You)' : ''}{' '}
              <span className="text-ink-muted">→</span> {payeeName}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-md border border-line p-1.5 text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <p className="mt-4 rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
            {error}
          </p>
        ) : null}

        {payeeDeleted ? (
          <div className="mt-5 rounded-lg border border-line bg-surface-elevated p-4 text-xs text-ink-muted">
            This member was deleted. Their balance stays in the ledger. A group admin must
            settle it.
          </div>
        ) : step === 'pay' ? (
          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="settle-amount"
                className="block text-xs font-medium text-ink-muted"
              >
                Amount ({currency})
              </label>
              <input
                id="settle-amount"
                value={amountInput}
                onChange={(event) => setAmountInput(event.target.value)}
                inputMode="decimal"
                placeholder="0.00"
                className="tabular-nums w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
              />
              {amountInput.trim().length > 0 && !amountValid ? (
                <p className="text-xs text-accent-coral">
                  Enter a valid amount greater than zero (up to 2 decimals).
                </p>
              ) : amountValid && initialAmountMinor > 0n && amountMinor !== initialAmountMinor ? (
                <p className="tabular-nums text-[11px] text-ink-muted">
                  Partial payment. Suggested: {formatMinor(initialAmountMinor, currency)}
                </p>
              ) : null}
            </div>

            {warningBlock}

            {payeeHandle && deepLink && qrPayload && payee ? (
              platform === 'mobile' && !showQr ? (
                <div className="space-y-2">
                  <a
                    href={deepLink}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
                  >
                    <Smartphone className="h-4 w-4" />
                    {amountFormatted ? `Pay ${amountFormatted} via UPI app` : 'Pay via UPI app'}
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowQr(true)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Show QR instead
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <UpiQrCard
                    payload={qrPayload}
                    recipientName={payee.display_name}
                    handle={payeeHandle}
                    amountFormatted={amountFormatted}
                  />
                  {platform === 'mobile' ? (
                    <button
                      type="button"
                      onClick={() => setShowQr(false)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Show UPI app button
                    </button>
                  ) : (
                    <a
                      href={deepLink}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open UPI app
                    </a>
                  )}
                </div>
              )
            ) : (
              <div className="space-y-2 rounded-lg border border-line bg-surface-elevated p-3 text-xs text-ink-muted">
                <p>
                  {payee?.status === 'placeholder'
                    ? 'This member has not claimed their account yet.'
                    : 'This member has no UPI ID on file.'}{' '}
                  You can still record a cash or direct payment.
                </p>
              </div>
            )}

            <CopyFallbackBar handle={payeeHandle ?? ''} amountFormatted={amountFormatted} />

            {payee?.status === 'placeholder' ? (
              <button
                type="button"
                onClick={() => {
                  void copyInviteLink();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {inviteCopied ? (
                  <Check className="h-3.5 w-3.5 text-accent-emerald" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {inviteCopied ? 'Invite link copied' : 'Copy invite link to claim'}
              </button>
            ) : null}

            <button
              type="button"
              disabled={!amountValid}
              onClick={() => setStep('verify')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {payeeHandle ? "I've paid" : 'Record cash/direct payment'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="tabular-nums rounded-lg border border-line bg-surface-elevated px-3 py-2.5 text-sm text-ink">
              {payerName} → {payeeName}
              <span className="ml-2 font-semibold">
                {amountValid ? formatMinor(payableMinor, currency) : '—'}
              </span>
            </div>

            {warningBlock}

            <UtrInput value={utr} onChange={setUtr} required={requireUtr} />
            {requireUtr ? (
              <p className="text-[11px] text-accent-amber">
                This organization group requires a 12-digit UTR.
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="settle-note" className="block text-xs font-medium text-ink-muted">
                Note (optional)
              </label>
              <textarea
                id="settle-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={200}
                placeholder="Cash, partial payment, reference…"
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
              />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setStep('pay')}
                disabled={saving}
                className="rounded-lg border border-line px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Mark as paid (awaiting confirmation)
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
