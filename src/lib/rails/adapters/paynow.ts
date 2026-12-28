import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

/** Phase 2 stub — unregistered by default. */
export const paynowRailAdapter: PaymentRailAdapter = {
  code: 'paynow',
  supportedCurrencies: ['SGD'],
  validateHandle(handle: string): boolean {
    const trimmed = handle.trim();
    // UEN (alphanumeric) or SG mobile number.
    return /^[0-9A-Z]{8,10}$/.test(trimmed.toUpperCase()) || /^\+?65\d{8}$/.test(trimmed);
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'PayNow UEN / mobile',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
