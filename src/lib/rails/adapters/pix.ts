import { formatMinor } from '../../engine/currency';
import type { PaymentIntentInput, PaymentRailAdapter } from '../types';

/** Phase 2 stub — unregistered by default. */
export const pixRailAdapter: PaymentRailAdapter = {
  code: 'pix',
  supportedCurrencies: ['BRL'],
  validateHandle(handle: string): boolean {
    const trimmed = handle.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
    if (/^\+?\d{10,15}$/.test(trimmed)) return true;
    // Random Pix keys (UUID-like) or CPF/CNPJ digits.
    return /^[0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12}$/.test(
      trimmed,
    ) || /^\d{11,14}$/.test(trimmed);
  },
  buildDeepLink(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildQrPayload(_input: PaymentIntentInput): string | null {
    return null;
  },
  buildCopyFallback(input: PaymentIntentInput) {
    return {
      label: 'Pix key',
      handle: input.handle,
      amountFormatted: formatMinor(input.amountMinor, input.currency),
    };
  },
};
