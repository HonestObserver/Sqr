/**
 * Pure helpers for the Add/Edit Expense form.
 * Uses only the bigint engine; zero Supabase or React imports.
 */
import { parseMinor } from './engine/currency';
import {
  splitEqual,
  splitExact,
  splitPercentage,
  splitShares,
} from './engine/split';
import type { ExpenseSplit, SplitType } from './engine/types';

export interface SplitFormRow {
  memberId: string;
  selected: boolean;
  /** Raw input: exact amount (₹), percentage (e.g. 33.33), or integer shares. */
  value: string;
}

export type SplitFormResult =
  | { ok: true; splits: ExpenseSplit[] }
  | { ok: false; error: string };

/** Parse percentage text (up to 2 decimals) into integer basis points. */
export function parsePercentToBasisPoints(input: string): bigint | null {
  const basisPoints = parseMinor(input);
  if (basisPoints === null || basisPoints < 0n || basisPoints > 10000n) return null;
  return basisPoints;
}

export function parseShares(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return BigInt(trimmed);
}

export function computeFormSplits(
  amountMinor: bigint,
  splitType: SplitType,
  rows: readonly SplitFormRow[],
): SplitFormResult {
  if (amountMinor <= 0n) {
    return { ok: false, error: 'Enter an amount greater than zero.' };
  }
  const selected = rows.filter((row) => row.selected);
  if (selected.length === 0) {
    return { ok: false, error: 'Select at least one member.' };
  }

  try {
    if (splitType === 'equal') {
      return {
        ok: true,
        splits: splitEqual(
          amountMinor,
          selected.map((row) => row.memberId),
        ),
      };
    }

    if (splitType === 'exact') {
      const entries = [];
      for (const row of selected) {
        const owed = parseMinor(row.value);
        if (owed === null || owed < 0n) {
          return { ok: false, error: 'Enter a valid exact amount for each selected member.' };
        }
        entries.push({ memberId: row.memberId, owedMinor: owed });
      }
      return { ok: true, splits: splitExact(amountMinor, entries) };
    }

    if (splitType === 'percentage') {
      const entries = [];
      for (const row of selected) {
        const basisPoints = parsePercentToBasisPoints(row.value);
        if (basisPoints === null) {
          return { ok: false, error: 'Enter a valid percentage (up to 2 decimals) for each selected member.' };
        }
        entries.push({ memberId: row.memberId, basisPoints });
      }
      return { ok: true, splits: splitPercentage(amountMinor, entries) };
    }

    const entries = [];
    for (const row of selected) {
      const shares = parseShares(row.value);
      if (shares === null) {
        return { ok: false, error: 'Enter whole-number shares for each selected member.' };
      }
      entries.push({ memberId: row.memberId, shares });
    }
    if (entries.every((entry) => entry.shares === 0n)) {
      return { ok: false, error: 'Enter at least one share greater than zero.' };
    }
    return { ok: true, splits: splitShares(amountMinor, entries) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not calculate the split.',
    };
  }
}

/** Optional raw_share metadata for edit replay (not used for money math). */
export function rawShareForRow(
  splitType: SplitType,
  value: string,
): number | null {
  if (splitType === 'percentage') {
    const basisPoints = parsePercentToBasisPoints(value);
    return basisPoints === null ? null : Number(basisPoints) / 100;
  }
  if (splitType === 'shares') {
    const shares = parseShares(value);
    return shares === null ? null : Number(shares);
  }
  return null;
}
