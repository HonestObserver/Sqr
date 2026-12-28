import { describe, expect, it } from 'vitest';
import { computeFormSplits, parsePercentToBasisPoints } from '../expense-form';
import type { SplitFormRow } from '../expense-form';

const rows = (...values: Array<[string, string, boolean?]>): SplitFormRow[] =>
  values.map(([memberId, value, selected = true]) => ({ memberId, value, selected }));

describe('expense form split helpers', () => {
  it('computes equal split with deterministic remainder', () => {
    const result = computeFormSplits(1000n, 'equal', rows(['m1', ''], ['m2', ''], ['m3', '']));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.splits).toEqual([
      { memberId: 'm1', owedMinor: 334n },
      { memberId: 'm2', owedMinor: 333n },
      { memberId: 'm3', owedMinor: 333n },
    ]);
  });

  it('computes exact split and rejects mismatched totals', () => {
    const ok = computeFormSplits(100000n, 'exact', rows(['m1', '400'], ['m2', '600']));
    expect(ok.ok).toBe(true);
    const bad = computeFormSplits(100000n, 'exact', rows(['m1', '400'], ['m2', '500']));
    expect(bad.ok).toBe(false);
  });

  it('parses percentage text into basis points without floats', () => {
    expect(parsePercentToBasisPoints('33.33')).toBe(3333n);
    expect(parsePercentToBasisPoints('100')).toBe(10000n);
    expect(parsePercentToBasisPoints('100.01')).toBeNull();
    expect(parsePercentToBasisPoints('-5')).toBeNull();
  });

  it('computes percentage and shares splits', () => {
    const pct = computeFormSplits(1000n, 'percentage', rows(['m1', '50'], ['m2', '50']));
    expect(pct.ok).toBe(true);
    if (pct.ok) {
      expect(pct.splits.reduce((sum, s) => sum + s.owedMinor, 0n)).toBe(1000n);
    }

    const shares = computeFormSplits(1000n, 'shares', rows(['m1', '1'], ['m2', '3']));
    expect(shares.ok).toBe(true);
    if (shares.ok) {
      expect(shares.splits).toEqual([
        { memberId: 'm1', owedMinor: 250n },
        { memberId: 'm2', owedMinor: 750n },
      ]);
    }
  });

  it('ignores unselected members and validates zero totals', () => {
    const result = computeFormSplits(
      500n,
      'equal',
      rows(['m1', '', true], ['m2', '', false]),
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.splits).toEqual([{ memberId: 'm1', owedMinor: 500n }]);

    const zeroShares = computeFormSplits(500n, 'shares', rows(['m1', '0']));
    expect(zeroShares.ok).toBe(false);
  });
});
