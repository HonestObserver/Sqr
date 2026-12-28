/**
 * Payment-rail adapter contract.
 * Pure TypeScript only: no React or Supabase imports.
 */

export type RailCode = 'upi' | 'venmo' | 'cashapp' | 'paypal' | 'sepa_epc' | 'pix' | 'paynow';

export type DevicePlatform = 'ios' | 'android' | 'web' | 'desktop' | 'unknown';

export interface PaymentIntentInput {
  handle: string;
  recipientName: string;
  amountMinor: bigint;
  currency: string;
  note: string;
  /** Optional short settlement ID (e.g. UPI tr). Must be parser-safe. */
  transactionRef?: string;
}

export interface CopyFallback {
  label: string;
  handle: string;
  amountFormatted: string;
}

export interface PaymentRailAdapter {
  readonly code: RailCode;
  readonly supportedCurrencies: readonly string[];
  validateHandle(handle: string): boolean;
  /** Deep link (e.g. upi://pay?...), or null when input is invalid. */
  buildDeepLink(input: PaymentIntentInput): string | null;
  /** QR payload string, or null when input is invalid. */
  buildQrPayload(input: PaymentIntentInput): string | null;
  /** Always exposed, regardless of platform, for manual fallback. */
  buildCopyFallback(input: PaymentIntentInput): CopyFallback;
  /** Optional reference validator (e.g. 12-digit numeric UPI UTR). */
  validateReference?(ref: string): boolean;
}

export interface RailResolveInput {
  rail?: RailCode;
  currency: string;
  platform?: DevicePlatform;
}
