import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

/** Phase 2 stub — unregistered by default. */
export const cashAppRailAdapter: PaymentRailAdapter = {
  code: 'cashapp',
  supportedCurrencies: ['USD'],
  validateHandle(handle: string): boolean {
    return /^\$?[a-zA-Z][a-zA-Z0-9]{2,20}$/.test(handle);
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'Cash App cashtag',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
