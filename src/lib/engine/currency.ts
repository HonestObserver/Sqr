import type { MinorUnit } from './types';

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

function groupDigits(digits: string, indian: boolean): string {
  if (digits.length <= 3) return digits;
  if (!indian) {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

/** Format minor units to a plain decimal string with exactly 2 fraction digits. */
export function formatMinorPlain(amountMinor: MinorUnit): string {
  const negative = amountMinor < 0n;
  const absolute = negative ? -amountMinor : amountMinor;
  const major = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${major.toString()}.${fraction}`;
}

/** Format minor units for display, e.g. ₹1,23,456.78 (INR) or $1,234.56 (USD). */
export function formatMinor(amountMinor: MinorUnit, currency = 'INR'): string {
  const code = currency.toUpperCase();
  const negative = amountMinor < 0n;
  const absolute = negative ? -amountMinor : amountMinor;
  const majorDigits = (absolute / 100n).toString();
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  const grouped = groupDigits(majorDigits, code === 'INR');
  const symbol = CURRENCY_SYMBOLS[code];
  const body = symbol ? `${symbol}${grouped}.${fraction}` : `${code} ${grouped}.${fraction}`;
  return negative ? `-${body}` : body;
}

/**
 * Parse a decimal major-unit string into bigint minor units without floats.
 * Accepts up to 2 decimal places and optional leading minus sign.
 */
export function parseMinor(input: string): MinorUnit | null {
  const trimmed = input.trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [majorPart, fractionPart = ''] = unsigned.split('.');
  const fraction = fractionPart.padEnd(2, '0');
  const value = BigInt(majorPart) * 100n + BigInt(fraction);
  return negative ? -value : value;
}

/** Parse basis points (0..10000) from an integer string without floats. */
export function parseBasisPoints(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = BigInt(trimmed);
  if (value < 0n || value > 10000n) return null;
  return value;
}
