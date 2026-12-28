import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

/** Phase 2 stub — unregistered by default. */
export const sepaEpcRailAdapter: PaymentRailAdapter = {
  code: 'sepa_epc',
  supportedCurrencies: ['EUR'],
  validateHandle(handle: string): boolean {
    // IBAN-style handle: 2-letter country + 2 check digits + up to 30 alphanumerics.
    return /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(handle.replace(/\s+/g, '').toUpperCase());
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'IBAN',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
