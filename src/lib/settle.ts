/**
 * Pure settlement submission helpers (no React/Supabase imports).
 * Amounts are bigint minor units; no floating-point money math.
 */
import { formatMinor, parseMinor } from './engine/currency';
import type { RailCode } from './rails/types';
import { validateUtr } from './rails/upi';

export const MAX_SAFE_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Parse a settlement amount input. Rejects 0, negative, invalid, NaN-like,
 * and non-safe-range values by returning null.
 */
export function parseSettlementAmount(input: string): bigint | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (trimmed.length === 0 || /nan|infinity/i.test(trimmed)) return null;
  const parsed = parseMinor(trimmed);
  if (parsed === null || parsed <= 0n) return null;
  if (parsed > MAX_SAFE_MINOR) return null;
  return parsed;
}

/** Exact bigint-derived amount string used by the copy fallback bar. */
export function settlementCopyAmount(amountMinor: bigint, currency: string): string {
  return formatMinor(amountMinor, currency);
}

export interface SettlementSubmissionInput {
  groupId: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: bigint;
  currency: string;
  utr: string;
  note: string;
  requireUtr: boolean;
  isPayer: boolean;
}

export interface SettlementRpcArgs {
  p_group_id: string;
  p_from_member_id: string;
  p_to_member_id: string;
  p_amount_minor: number;
  p_currency: string;
  p_base_amount_minor: number;
  p_rail: RailCode;
  p_utr_reference: string | null;
  p_note: string | null;
}

export type SettlementSubmissionResult =
  | { ok: true; args: SettlementRpcArgs }
  | { ok: false; error: string };

/**
 * Validate and build mark_settlement_paid RPC args.
 * The RPC always inserts a fresh PENDING_CONFIRMATION row (no row id or status
 * arg), so a disputed retry never mutates the historical disputed settlement.
 */
export function buildSettlementSubmission(
  input: SettlementSubmissionInput,
): SettlementSubmissionResult {
  if (!input.isPayer) {
    return { ok: false, error: 'Only the payer can mark this payment.' };
  }
  if (typeof input.amountMinor !== 'bigint') {
    return { ok: false, error: 'Enter a valid amount greater than zero (up to 2 decimals).' };
  }
  if (input.amountMinor <= 0n) {
    return { ok: false, error: 'Amount must be greater than zero.' };
  }
  if (input.amountMinor > MAX_SAFE_MINOR) {
    return { ok: false, error: 'Amount is too large.' };
  }
  if (input.fromMemberId === input.toMemberId) {
    return { ok: false, error: 'Payer and payee must differ.' };
  }

  const cleanUtr = input.utr.trim();
  if (input.requireUtr && cleanUtr.length === 0) {
    return { ok: false, error: 'UTR is required for this organization group.' };
  }
  if (cleanUtr.length > 0 && !validateUtr(cleanUtr)) {
    return { ok: false, error: 'UTR must be exactly 12 numeric digits.' };
  }

  const cleanNote = input.note.trim();
  return {
    ok: true,
    args: {
      p_group_id: input.groupId,
      p_from_member_id: input.fromMemberId,
      p_to_member_id: input.toMemberId,
      p_amount_minor: Number(input.amountMinor),
      p_currency: input.currency,
      p_base_amount_minor: Number(input.amountMinor),
      p_rail: 'upi',
      p_utr_reference: cleanUtr.length > 0 ? cleanUtr : null,
      p_note: cleanNote.length > 0 ? cleanNote : null,
    },
  };
}
