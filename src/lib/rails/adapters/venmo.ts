import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

/** Phase 2 stub — unregistered by default. */
export const venmoRailAdapter: PaymentRailAdapter = {
  code: 'venmo',
  supportedCurrencies: ['USD'],
  validateHandle(handle: string): boolean {
    return /^[a-zA-Z0-9_-]{4,30}$/.test(handle);
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'Venmo handle',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
