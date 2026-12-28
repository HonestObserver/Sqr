import { describe, expect, it } from 'vitest';
import { computeNetBalances, sumBalances } from '../balances';
import { formatMinor, formatMinorPlain, parseBasisPoints, parseMinor } from '../currency';
import { netFromTransfers, computePairwiseTransfers } from '../pairwise';
import { simplifyBalances, simplifyLedger } from '../simplified';
import {
  allocateByWeights,
  splitEqual,
  splitExact,
  splitPercentage,
  splitShares,
} from '../split';
import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  NetBalances,
  TransferEdge,
} from '../types';
import { getRailAdapter, listRailAdapters, resolveRailAdapter } from '@/lib/rails/registry';
import { upiRailAdapter, validateUtr, validateVpa } from '@/lib/rails/upi';
import type { PaymentIntentInput } from '@/lib/rails/types';

const members: LedgerMember[] = [
  { id: 'alice', displayName: 'Alice', status: 'active' },
  { id: 'bob', displayName: 'Bob', status: 'active' },
  { id: 'carol', displayName: 'Carol', status: 'active' },
  { id: 'dave', displayName: 'Dave', status: 'placeholder' },
  { id: 'eve', displayName: 'Deleted Member', status: 'deleted' },
];

function assertConservation(balances: NetBalances): void {
  expect(sumBalances(balances)).toBe(0n);
}

function expense(
  id: string,
  paidByMemberId: string,
  amountMinor: bigint,
  splits: LedgerExpense['splits'],
): LedgerExpense {
  return { id, paidByMemberId, amountMinor, splits };
}

function settlement(
  id: string,
  fromMemberId: string,
  toMemberId: string,
  amountMinor: bigint,
  status: LedgerSettlement['status'],
): LedgerSettlement {
  return { id, fromMemberId, toMemberId, amountMinor, status };
}

describe('split allocation', () => {
  it('equal split distributes remainder paise deterministically by member_id ASC', () => {
    const splits = splitEqual(100n, ['carol', 'alice', 'bob']);
    expect(splits).toEqual([
      { memberId: 'alice', owedMinor: 34n },
      { memberId: 'bob', owedMinor: 33n },
      { memberId: 'carol', owedMinor: 33n },
    ]);
    expect(splits.reduce((s, x) => s + x.owedMinor, 0n)).toBe(100n);
  });

  it('equal split handles 1 paise and large values without floats', () => {
    const one = splitEqual(1n, ['b', 'a']);
    expect(one).toEqual([
      { memberId: 'a', owedMinor: 1n },
      { memberId: 'b', owedMinor: 0n },
    ]);
    const large = splitEqual(1000000000000000001n, ['a', 'b', 'c']);
    expect(large.reduce((s, x) => s + x.owedMinor, 0n)).toBe(1000000000000000001n);
  });

  it('exact split requires sum to equal amount', () => {
    const splits = splitExact(1000n, [
      { memberId: 'bob', owedMinor: 300n },
      { memberId: 'alice', owedMinor: 700n },
    ]);
    expect(splits).toEqual([
      { memberId: 'alice', owedMinor: 700n },
      { memberId: 'bob', owedMinor: 300n },
    ]);
    expect(() =>
      splitExact(1000n, [
        { memberId: 'alice', owedMinor: 700n },
        { memberId: 'bob', owedMinor: 200n },
      ]),
    ).toThrow();
    expect(() => splitExact(1000n, [{ memberId: 'alice', owedMinor: -1n }])).toThrow();
  });

  it('percentage split uses basis points and largest remainder', () => {
    const splits = splitPercentage(100n, [
      { memberId: 'alice', basisPoints: 3333n },
      { memberId: 'bob', basisPoints: 3333n },
      { memberId: 'carol', basisPoints: 3334n },
    ]);
    expect(splits.reduce((s, x) => s + x.owedMinor, 0n)).toBe(100n);
    // carol has the largest remainder and receives the leftover paise.
    expect(splits).toEqual([
      { memberId: 'alice', owedMinor: 33n },
      { memberId: 'bob', owedMinor: 33n },
      { memberId: 'carol', owedMinor: 34n },
    ]);
    expect(() =>
      splitPercentage(100n, [{ memberId: 'alice', basisPoints: 9999n }]),
    ).toThrow();
  });

  it('shares split uses largest remainder and tie-break by member_id ASC', () => {
    const splits = splitShares(100n, [
      { memberId: 'bob', shares: 1n },
      { memberId: 'alice', shares: 1n },
      { memberId: 'carol', shares: 1n },
    ]);
    expect(splits).toEqual([
      { memberId: 'alice', owedMinor: 34n },
      { memberId: 'bob', owedMinor: 33n },
      { memberId: 'carol', owedMinor: 33n },
    ]);
    const weighted = splitShares(1000n, [
      { memberId: 'alice', shares: 2n },
      { memberId: 'bob', shares: 1n },
    ]);
    expect(weighted).toEqual([
      { memberId: 'alice', owedMinor: 667n },
      { memberId: 'bob', owedMinor: 333n },
    ]);
    expect(() => splitShares(100n, [{ memberId: 'a', shares: 0n }])).toThrow();
  });

  it('allocateByWeights rejects duplicate members and zero totals', () => {
    expect(() =>
      allocateByWeights(100n, [
        { memberId: 'a', weight: 1n },
        { memberId: 'a', weight: 1n },
      ]),
    ).toThrow();
    expect(() => allocateByWeights(100n, [{ memberId: 'a', weight: 0n }])).toThrow();
  });
});

describe('balances and settlement states', () => {
  it('computes net balances and conserves zero sum', () => {
    const expenses = [
      expense('e1', 'alice', 3000n, splitEqual(3000n, ['alice', 'bob', 'carol'])),
    ];
    const balances = computeNetBalances(members, expenses, []);
    expect(balances.alice).toBe(2000n);
    expect(balances.bob).toBe(-1000n);
    expect(balances.carol).toBe(-1000n);
    expect(balances.dave).toBe(0n);
    assertConservation(balances);
  });

  it('applies only CONFIRMED settlements; PENDING, DISPUTED, CANCELLED are non-authoritative', () => {
    const expenses = [expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'bob']))];
    const settlements = [
      settlement('s1', 'bob', 'alice', 300n, 'PENDING_CONFIRMATION'),
      settlement('s2', 'bob', 'alice', 200n, 'DISPUTED'),
      settlement('s3', 'bob', 'alice', 100n, 'CANCELLED'),
    ];
    const pending = computeNetBalances(members, expenses, settlements);
    expect(pending.alice).toBe(500n);
    expect(pending.bob).toBe(-500n);
    assertConservation(pending);

    const confirmed = computeNetBalances(members, expenses, [
      ...settlements,
      settlement('s4', 'bob', 'alice', 200n, 'CONFIRMED'),
    ]);
    expect(confirmed.alice).toBe(300n);
    expect(confirmed.bob).toBe(-300n);
    assertConservation(confirmed);
  });

  it('supports partial confirmed settlements without altering conservation', () => {
    const expenses = [expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'bob']))];
    const settlements = [settlement('s1', 'bob', 'alice', 300n, 'CONFIRMED')];
    const balances = computeNetBalances(members, expenses, settlements);
    expect(balances.alice).toBe(200n);
    expect(balances.bob).toBe(-200n);
    assertConservation(balances);
  });

  it('excludes soft-deleted expenses from balances', () => {
    const expenses = [
      expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'bob'])),
      {
        ...expense('e2', 'bob', 500n, splitEqual(500n, ['alice', 'bob'])),
        isDeleted: true,
      },
    ];
    const balances = computeNetBalances(members, expenses, []);
    expect(balances.alice).toBe(500n);
    expect(balances.bob).toBe(-500n);
    assertConservation(balances);
  });
});

describe('simplified greedy engine', () => {
  it('matches largest creditor with largest debtor deterministically', () => {
    const balances: NetBalances = {
      alice: 2000n,
      bob: -1000n,
      carol: -1000n,
    };
    const edges = simplifyBalances(balances);
    expect(edges).toEqual([
      { fromMemberId: 'bob', toMemberId: 'alice', amountMinor: 1000n },
      { fromMemberId: 'carol', toMemberId: 'alice', amountMinor: 1000n },
    ]);
  });

  it('uses member_id ASC tie-break and guarantees at most n-1 transfers', () => {
    const balances: NetBalances = {
      d: -500n,
      c: -500n,
      b: 500n,
      a: 500n,
    };
    const edges = simplifyBalances(balances);
    expect(edges.length).toBeLessThanOrEqual(3);
    expect(edges[0]).toEqual({ fromMemberId: 'c', toMemberId: 'a', amountMinor: 500n });
    expect(edges[1]).toEqual({ fromMemberId: 'd', toMemberId: 'b', amountMinor: 500n });
  });

  it('returns no edges when balances are settled', () => {
    expect(simplifyBalances({ alice: 0n, bob: 0n })).toEqual([]);
  });

  it('simplifies a chain ledger and conserves balances', () => {
    const expenses = [
      expense('e1', 'alice', 500n, splitEqual(500n, ['alice', 'bob'])),
      expense('e2', 'bob', 500n, splitEqual(500n, ['bob', 'carol'])),
    ];
    const edges = simplifyLedger(members, expenses, []);
    expect(edges).toEqual([{ fromMemberId: 'carol', toMemberId: 'alice', amountMinor: 250n }]);
    const balances = computeNetBalances(members, expenses, []);
    assertConservation(balances);
    assertConservation(netFromTransfers(members, edges));
  });
});

describe('pairwise direct engine and cross-mode parity', () => {
  it('nets strictly within each unordered pair', () => {
    const expenses = [
      expense('e1', 'alice', 500n, splitEqual(500n, ['alice', 'bob'])),
      expense('e2', 'bob', 500n, splitEqual(500n, ['bob', 'carol'])),
    ];
    const edges = computePairwiseTransfers(members, expenses, []);
    expect(edges).toEqual([
      { fromMemberId: 'bob', toMemberId: 'alice', amountMinor: 250n },
      { fromMemberId: 'carol', toMemberId: 'bob', amountMinor: 250n },
    ]);
  });

  it('handles cross-mode confirmed settlement: A->B, B->C, C paid A in simplified', () => {
    const expenses = [
      expense('e1', 'alice', 500n, splitEqual(500n, ['alice', 'bob'])),
      expense('e2', 'bob', 500n, splitEqual(500n, ['bob', 'carol'])),
    ];
    const simplifiedEdge = { fromMemberId: 'carol', toMemberId: 'alice', amountMinor: 250n };
    const settlements = [
      settlement('s1', simplifiedEdge.fromMemberId, simplifiedEdge.toMemberId, 250n, 'CONFIRMED'),
    ];

    // Simplified view is fully settled.
    expect(simplifyLedger(members, expenses, settlements)).toEqual([]);

    // Pairwise view preserves transparency of the cross-settled transfer.
    const pairwise = computePairwiseTransfers(members, expenses, settlements);
    expect(pairwise).toEqual([
      { fromMemberId: 'alice', toMemberId: 'carol', amountMinor: 250n },
      { fromMemberId: 'bob', toMemberId: 'alice', amountMinor: 250n },
      { fromMemberId: 'carol', toMemberId: 'bob', amountMinor: 250n },
    ]);

    const balances = computeNetBalances(members, expenses, settlements);
    expect(balances.alice).toBe(0n);
    expect(balances.bob).toBe(0n);
    expect(balances.carol).toBe(0n);
    expect(netFromTransfers(members, pairwise)).toEqual(balances);
    assertConservation(balances);
  });

  it('ignores PENDING_CONFIRMATION and DISPUTED settlements in pairwise mode', () => {
    const expenses = [expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'bob']))];
    const settlements = [
      settlement('s1', 'bob', 'alice', 500n, 'PENDING_CONFIRMATION'),
      settlement('s2', 'bob', 'alice', 500n, 'DISPUTED'),
    ];
    expect(computePairwiseTransfers(members, expenses, settlements)).toEqual([
      { fromMemberId: 'bob', toMemberId: 'alice', amountMinor: 500n },
    ]);
  });

  it('has cross-mode parity for mixed splits, partial settlement and zeroed members', () => {
    const expenses = [
      expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'bob', 'carol'])),
      expense(
        'e2',
        'bob',
        777n,
        splitPercentage(777n, [
          { memberId: 'alice', basisPoints: 2500n },
          { memberId: 'bob', basisPoints: 5000n },
          { memberId: 'carol', basisPoints: 2500n },
        ]),
      ),
      expense(
        'e3',
        'carol',
        1001n,
        splitShares(1001n, [
          { memberId: 'alice', shares: 2n },
          { memberId: 'bob', shares: 3n },
          { memberId: 'carol', shares: 5n },
        ]),
      ),
      expense('e4', 'alice', 100n, splitExact(100n, [{ memberId: 'bob', owedMinor: 100n }])),
    ];
    const settlements = [
      settlement('s1', 'bob', 'alice', 333n, 'CONFIRMED'),
      settlement('s2', 'carol', 'alice', 200n, 'PENDING_CONFIRMATION'),
      settlement('s3', 'carol', 'bob', 111n, 'CONFIRMED'),
    ];

    const balances = computeNetBalances(members, expenses, settlements);
    assertConservation(balances);

    const simplified = simplifyLedger(members, expenses, settlements);
    const pairwise = computePairwiseTransfers(members, expenses, settlements);

    expect(netFromTransfers(members, simplified)).toEqual(balances);
    expect(netFromTransfers(members, pairwise)).toEqual(balances);
    expect(sumBalances(netFromTransfers(members, simplified))).toBe(0n);
    expect(sumBalances(netFromTransfers(members, pairwise))).toBe(0n);
  });
});

describe('deleted and placeholder members', () => {
  it('keeps deleted and placeholder members in ledger math without shifts', () => {
    const expenses = [
      expense('e1', 'alice', 1200n, splitEqual(1200n, ['alice', 'dave', 'eve'])),
    ];
    const balances = computeNetBalances(members, expenses, []);
    expect(balances.alice).toBe(800n);
    expect(balances.dave).toBe(-400n);
    expect(balances.eve).toBe(-400n);
    assertConservation(balances);

    const edges = simplifyBalances(balances);
    expect(netFromTransfers(members, edges)).toEqual(balances);
    expect(edges.every((e) => e.amountMinor > 0n)).toBe(true);

    const pairwise = computePairwiseTransfers(members, expenses, []);
    expect(netFromTransfers(members, pairwise)).toEqual(balances);
    assertConservation(netFromTransfers(members, pairwise));
  });

  it('allows deleted member to settle confirmed and remain conservatively zero', () => {
    const expenses = [
      expense('e1', 'alice', 1000n, splitEqual(1000n, ['alice', 'eve'])),
    ];
    const settlements = [settlement('s1', 'eve', 'alice', 500n, 'CONFIRMED')];
    const balances = computeNetBalances(members, expenses, settlements);
    expect(balances.eve).toBe(0n);
    expect(balances.alice).toBe(0n);
    assertConservation(balances);
    expect(simplifyBalances(balances)).toEqual([]);
    expect(computePairwiseTransfers(members, expenses, settlements)).toEqual([]);
  });
});

describe('currency formatting and parsing', () => {
  it('formats INR with Indian grouping and 2 decimals', () => {
    expect(formatMinor(65000n)).toBe('₹650.00');
    expect(formatMinor(12345678n)).toBe('₹1,23,456.78');
    expect(formatMinor(5n)).toBe('₹0.05');
    expect(formatMinor(-65000n)).toBe('-₹650.00');
    expect(formatMinor(123456n, 'USD')).toBe('$1,234.56');
  });

  it('formats plain minor strings strictly to 2 decimals', () => {
    expect(formatMinorPlain(65000n)).toBe('650.00');
    expect(formatMinorPlain(5n)).toBe('0.05');
    expect(formatMinorPlain(100n)).toBe('1.00');
  });

  it('parses decimal strings to exact bigint minor units', () => {
    expect(parseMinor('19.99')).toBe(1999n);
    expect(parseMinor('0.1')).toBe(10n);
    expect(parseMinor('0.2')).toBe(20n);
    expect(parseMinor('650')).toBe(65000n);
    expect(parseMinor('1,234.50')).toBe(123450n);
    expect(parseMinor('10.999')).toBeNull();
    expect(parseMinor('abc')).toBeNull();
    expect(parseMinor('')).toBeNull();
    expect(parseBasisPoints('3333')).toBe(3333n);
    expect(parseBasisPoints('10001')).toBeNull();
    expect(parseBasisPoints('12.5')).toBeNull();
  });
});

describe('UPI rail adapter', () => {
  const baseInput: PaymentIntentInput = {
    handle: 'priya@okaxis',
    recipientName: 'Priya Sharma',
    amountMinor: 65050n,
    currency: 'INR',
    note: 'Dinner at cafe! #1',
  };

  it('validates VPA handles', () => {
    expect(validateVpa('priya@okaxis')).toBe(true);
    expect(validateVpa('a.b_c-d@ybl')).toBe(true);
    expect(validateVpa(' priya@okaxis')).toBe(false);
    expect(validateVpa('priya')).toBe(false);
    expect(validateVpa('@okaxis')).toBe(false);
    expect(validateVpa('priya@')).toBe(false);
    expect(validateVpa('priya@@okaxis')).toBe(false);
    expect(validateVpa('priya..sharma@okaxis')).toBe(false);
    expect(validateVpa('priya@1axis')).toBe(false);
    expect(upiRailAdapter.validateHandle('priya@okaxis')).toBe(true);
  });

  it('builds deep link with am strictly 2 decimals and sanitized tn', () => {
    const link = upiRailAdapter.buildDeepLink(baseInput);
    expect(link).not.toBeNull();
    expect(link).toContain('upi://pay?');
    expect(link).toContain('pa=priya%40okaxis');
    expect(link).toContain('am=650.50');
    expect(link).toContain('cu=INR');
    expect(link).toContain('tn=Dinner%20at%20cafe%201');
    expect(link).not.toContain('#');
    expect(upiRailAdapter.buildQrPayload(baseInput)).toBe(link);
  });

  it('formats am for small and exact amounts', () => {
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, amountMinor: 5n })).toContain('am=0.05');
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, amountMinor: 100n })).toContain('am=1.00');
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, amountMinor: 0n })).toBeNull();
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, amountMinor: -1n })).toBeNull();
  });

  it('returns null deep link for invalid handle or unsupported currency', () => {
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, handle: 'bad' })).toBeNull();
    expect(upiRailAdapter.buildDeepLink({ ...baseInput, currency: 'USD' })).toBeNull();
    expect(upiRailAdapter.buildQrPayload({ ...baseInput, handle: 'bad' })).toBeNull();
  });

  it('sanitizes tn to alphanumeric/spaces max 50 chars', () => {
    const longNote = `${'a'.repeat(40)} !@#$ ${'b'.repeat(40)}`;
    const link = upiRailAdapter.buildDeepLink({ ...baseInput, note: longNote }) ?? '';
    const match = /[?&]tn=([^&]*)/.exec(link);
    expect(match).not.toBeNull();
    const tn = decodeURIComponent(match![1]);
    expect(tn.length).toBeLessThanOrEqual(50);
    expect(tn).toMatch(/^[a-zA-Z0-9 ]+$/);
  });

  it('keeps optional tr parser-safe and omits when empty', () => {
    const withRef = upiRailAdapter.buildDeepLink({
      ...baseInput,
      transactionRef: 'settle-123/45!abc',
    });
    expect(withRef).toContain('tr=settle12345abc');

    const withoutRef = upiRailAdapter.buildDeepLink({ ...baseInput });
    expect(withoutRef).not.toContain('tr=');

    const emptyRef = upiRailAdapter.buildDeepLink({ ...baseInput, transactionRef: '!!!' });
    expect(emptyRef).not.toContain('tr=');
  });

  it('always exposes copy fallback with formatted handle and amount', () => {
    const fallback = upiRailAdapter.buildCopyFallback(baseInput);
    expect(fallback).toEqual({
      label: 'UPI ID',
      handle: 'priya@okaxis',
      amountFormatted: '₹650.50',
    });
    const longRef = upiRailAdapter.buildCopyFallback({ ...baseInput, amountMinor: 5n });
    expect(longRef.amountFormatted).toBe('₹0.05');
  });

  it('validates 12-digit numeric UTRs', () => {
    expect(validateUtr('123456789012')).toBe(true);
    expect(upiRailAdapter.validateReference?.('000000000000')).toBe(true);
    expect(validateUtr('12345678901')).toBe(false);
    expect(validateUtr('1234567890123')).toBe(false);
    expect(validateUtr('12345678901a')).toBe(false);
    expect(validateUtr('')).toBe(false);
  });

  it('registry resolves UPI for INR and rejects unsupported currencies', () => {
    expect(listRailAdapters().map((a) => a.code)).toContain('upi');
    expect(getRailAdapter('upi')?.code).toBe('upi');
    expect(resolveRailAdapter({ currency: 'INR', platform: 'android' })?.code).toBe('upi');
    expect(resolveRailAdapter({ rail: 'upi', currency: 'INR' })?.code).toBe('upi');
    expect(resolveRailAdapter({ rail: 'upi', currency: 'USD' })).toBeNull();
    expect(resolveRailAdapter({ currency: 'USD' })).toBeNull();
  });
});

describe('deterministic projections do not mutate inputs', () => {
  it('keeps expense and settlement arrays unchanged across both modes', () => {
    const expenses = [expense('e1', 'alice', 300n, splitEqual(300n, ['alice', 'bob', 'carol']))];
    const settlements = [settlement('s1', 'bob', 'alice', 50n, 'CONFIRMED')];
    const expenseSnapshot = JSON.stringify(expenses, (_, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    );
    const settlementSnapshot = JSON.stringify(settlements, (_, v) =>
      typeof v === 'bigint' ? v.toString() : v,
    );

    const simplified = simplifyLedger(members, expenses, settlements);
    const pairwise: TransferEdge[] = computePairwiseTransfers(members, expenses, settlements);

    expect(JSON.stringify(expenses, (_, v) => (typeof v === 'bigint' ? v.toString() : v))).toBe(
      expenseSnapshot,
    );
    expect(
      JSON.stringify(settlements, (_, v) => (typeof v === 'bigint' ? v.toString() : v)),
    ).toBe(settlementSnapshot);
    expect(simplified.length).toBeGreaterThan(0);
    expect(pairwise.length).toBeGreaterThan(0);
  });
});
