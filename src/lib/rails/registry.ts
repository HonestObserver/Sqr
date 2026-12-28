import type { PaymentRailAdapter, RailCode, RailResolveInput } from './types';
import { upiRailAdapter } from './upi';

const adapters = new Map<RailCode, PaymentRailAdapter>();

export function registerRailAdapter(adapter: PaymentRailAdapter): void {
  adapters.set(adapter.code, adapter);
}

export function getRailAdapter(code: RailCode): PaymentRailAdapter | null {
  return adapters.get(code) ?? null;
}

export function listRailAdapters(): PaymentRailAdapter[] {
  return [...adapters.values()].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
}

/**
 * Resolve the best adapter for (rail, currency, platform).
 * Explicit rail wins when registered and currency-compatible; otherwise the
 * first registered adapter supporting the currency (sorted by code) is used.
 */
export function resolveRailAdapter(input: RailResolveInput): PaymentRailAdapter | null {
  const currency = input.currency.toUpperCase();

  if (input.rail) {
    const explicit = adapters.get(input.rail);
    if (explicit && explicit.supportedCurrencies.includes(currency)) {
      return explicit;
    }
    return null;
  }

  for (const adapter of listRailAdapters()) {
    if (adapter.supportedCurrencies.includes(currency)) {
      return adapter;
    }
  }
  return null;
}

registerRailAdapter(upiRailAdapter);
