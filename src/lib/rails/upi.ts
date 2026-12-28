import { formatMinor, formatMinorPlain } from '../engine/currency';
import type { CopyFallback, PaymentIntentInput, PaymentRailAdapter } from './types';

const VPA_LOCAL = /^[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,254}[a-zA-Z0-9])?$/;
const VPA_DOMAIN = /^[a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9]+)*$/;
const UTR_PATTERN = /^\d{12}$/;
const MAX_NOTE_LENGTH = 50;
const MAX_REF_LENGTH = 35;

export function validateVpa(handle: string): boolean {
  if (typeof handle !== 'string') return false;
  const trimmed = handle.trim();
  if (trimmed !== handle) return false;
  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (local.length < 2 || local.length > 256) return false;
  if (local.includes('..') || domain.includes('..')) return false;
  if (!VPA_LOCAL.test(local)) return false;
  if (domain.length < 2 || domain.length > 64) return false;
  if (!VPA_DOMAIN.test(domain)) return false;
  return true;
}

/** Sanitize note to alphanumeric/spaces, max 50 chars. */
export function sanitizeNote(note: string): string {
  return note
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NOTE_LENGTH)
    .trim();
}

/** Sanitize transaction reference to alphanumeric, max 35 chars; null if empty. */
export function sanitizeTransactionRef(ref: string | undefined): string | null {
  if (!ref) return null;
  const cleaned = ref.replace(/[^a-zA-Z0-9]/g, '').slice(0, MAX_REF_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizeRecipientName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._\- ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateUtr(ref: string): boolean {
  return typeof ref === 'string' && UTR_PATTERN.test(ref.trim());
}

export const upiRailAdapter: PaymentRailAdapter = {
  code: 'upi',
  supportedCurrencies: ['INR'],

  validateHandle(handle: string): boolean {
    return validateVpa(handle);
  },

  buildDeepLink(input: PaymentIntentInput): string | null {
    if (!validateVpa(input.handle)) return null;
    if (input.currency.toUpperCase() !== 'INR') return null;
    if (input.amountMinor <= 0n) return null;

    const params: string[] = [
      `pa=${encodeURIComponent(input.handle)}`,
      `am=${formatMinorPlain(input.amountMinor)}`,
      'cu=INR',
    ];

    const payeeName = sanitizeRecipientName(input.recipientName);
    if (payeeName.length > 0) {
      params.push(`pn=${encodeURIComponent(payeeName)}`);
    }

    const note = sanitizeNote(input.note);
    if (note.length > 0) {
      params.push(`tn=${encodeURIComponent(note)}`);
    }

    const tr = sanitizeTransactionRef(input.transactionRef);
    if (tr) {
      params.push(`tr=${encodeURIComponent(tr)}`);
    }

    return `upi://pay?${params.join('&')}`;
  },

  buildQrPayload(input: PaymentIntentInput): string | null {
    return this.buildDeepLink(input);
  },

  buildCopyFallback(input: PaymentIntentInput): CopyFallback {
    return {
      label: 'UPI ID',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, 'INR'),
    };
  },

  validateReference(ref: string): boolean {
    return validateUtr(ref);
  },
};
