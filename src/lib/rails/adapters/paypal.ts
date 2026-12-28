import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

const PAYPAL_METHODS = ['paypal', 'venmo'] as const;

/** Phase 2 stub — unregistered by default. */
export const paypalRailAdapter: PaymentRailAdapter = {
  code: 'paypal',
  supportedCurrencies: ['USD', 'EUR', 'GBP', 'INR'],
  validateHandle(handle: string): boolean {
    if (PAYPAL_METHODS.some((method) => method === handle.toLowerCase())) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(handle);
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'PayPal handle',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
