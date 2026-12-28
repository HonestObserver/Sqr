import { describe, expect, it } from 'vitest';
import { buildCsv } from '../compliance/exports/csv';
import { formatMinor, formatMinorPlain } from '../engine/currency';
import { listRailAdapters, resolveRailAdapter } from '../rails/registry';
import { upiRailAdapter } from '../rails/upi';
import {
  buildSettlementSubmission,
  parseSettlementAmount,
  settlementCopyAmount,
} from '../settle';

describe('settlement amount validation (M4 regression)', () => {
  it('rejects zero, negative, NaN-like, and invalid inputs', () => {
    for (const bad of ['', '   ', '0', '0.00', '-1', '-0.01', 'NaN', 'abc', '1.234', 'Infinity', '1.2.3']) {
      expect(parseSettlementAmount(bad)).toBeNull();
    }
  });

  it('accepts positive decimal inputs as exact bigint minor units', () => {
    expect(parseSettlementAmount('1')).toBe(100n);
    expect(parseSettlementAmount('1.5')).toBe(150n);
    expect(parseSettlementAmount('123456.78')).toBe(12345678n);
    expect(parseSettlementAmount(' 0.01 ')).toBe(1n);
  });

  it('rejects values outside the safe integer range for RPC transport', () => {
    expect(parseSettlementAmount('99999999999999999.99')).toBeNull();
  });

  it('buildSettlementSubmission refuses invalid amounts before any RPC call', () => {
    const base = {
      groupId: 'g1',
      fromMemberId: 'm1',
      toMemberId: 'm2',
      currency: 'INR',
      utr: '',
      note: '',
      requireUtr: false,
      isPayer: true,
    };
    expect(buildSettlementSubmission({ ...base, amountMinor: 0n })).toEqual({
      ok: false,
      error: 'Amount must be greater than zero.',
    });
    expect(buildSettlementSubmission({ ...base, amountMinor: -500n }).ok).toBe(false);
    expect(
      buildSettlementSubmission({
        ...base,
        amountMinor: 1000n,
        isPayer: false,
      }).ok,
    ).toBe(false);
    // NaN cannot be passed as bigint; a non-bigint runtime value is rejected.
    expect(
      buildSettlementSubmission({
        ...base,
        amountMinor: Number.NaN as unknown as bigint,
      }).ok,
    ).toBe(false);
  });
});

describe('copy fallback amount strings (M4 regression)', () => {
  it('copies the exact bigint-derived amount with no float drift', () => {
    const cases: Array<[bigint, string]> = [
      [1n, '₹0.01'],
      [101n, '₹1.01'],
      [123456789n, '₹12,34,567.89'],
      [9007199254740991n, '₹9,00,71,99,25,47,409.91'],
    ];
    for (const [minor, expected] of cases) {
      expect(settlementCopyAmount(minor, 'INR')).toBe(expected);
      expect(formatMinor(minor, 'INR')).toBe(expected);
      const fallback = upiRailAdapter.buildCopyFallback({
        handle: 'priya@bank',
        recipientName: 'Priya',
        amountMinor: minor,
        currency: 'INR',
        note: 'Sqr settle',
      });
      expect(fallback.amountFormatted).toBe(expected);
    }
    // 0.1 + 0.2 style inputs never appear: arithmetic is pure bigint.
    expect(formatMinorPlain(20n + 10n)).toBe('0.30');
  });

  it('deep link am uses exact two-decimal bigint formatting', () => {
    const link = upiRailAdapter.buildDeepLink({
      handle: 'priya@bank',
      recipientName: 'Priya',
      amountMinor: 65000n,
      currency: 'INR',
      note: 'Sqr settle',
    });
    expect(link).toContain('am=650.00');
    expect(link).toContain('pa=priya%40bank');
    expect(link).toContain('cu=INR');
  });
});

describe('disputed retry resubmission (M4 regression)', () => {
  it('creates args for a fresh PENDING_CONFIRMATION insert without mutating history', () => {
    const submission = buildSettlementSubmission({
      groupId: 'g1',
      fromMemberId: 'm1',
      toMemberId: 'm2',
      amountMinor: 65000n,
      currency: 'INR',
      utr: '123456789012',
      note: 'Corrected UTR after dispute',
      requireUtr: true,
      isPayer: true,
    });
    expect(submission.ok).toBe(true);
    if (!submission.ok) return;

    // mark_settlement_paid has no id/status/dispute args: it always inserts a
    // new row with status PENDING_CONFIRMATION and null dispute_reason, so the
    // disputed row and its audit trail are never updated.
    expect(Object.keys(submission.args).sort()).toEqual([
      'p_amount_minor',
      'p_base_amount_minor',
      'p_currency',
      'p_from_member_id',
      'p_group_id',
      'p_note',
      'p_rail',
      'p_to_member_id',
      'p_utr_reference',
    ]);
    expect(submission.args).not.toHaveProperty('p_id');
    expect(submission.args).not.toHaveProperty('p_status');
    expect(submission.args).not.toHaveProperty('p_dispute_reason');
    expect(submission.args.p_utr_reference).toBe('123456789012');
    expect(submission.args.p_note).toBe('Corrected UTR after dispute');
  });

  it('requires a 12-digit UTR for org groups and validates optional UTRs', () => {
    const base = {
      groupId: 'g1',
      fromMemberId: 'm1',
      toMemberId: 'm2',
      amountMinor: 1000n,
      currency: 'INR',
      utr: '',
      note: '',
      requireUtr: true,
      isPayer: true,
    };
    expect(buildSettlementSubmission(base).ok).toBe(false);
    expect(buildSettlementSubmission({ ...base, utr: '12345' }).ok).toBe(false);
    expect(
      buildSettlementSubmission({ ...base, requireUtr: false, utr: '12345' }).ok,
    ).toBe(false);
    expect(
      buildSettlementSubmission({ ...base, requireUtr: false, utr: '123456789012' }).ok,
    ).toBe(true);
  });
});

describe('Phase 2 rail stubs stay unregistered', () => {
  it('only registers UPI in Phase 1', () => {
    expect(listRailAdapters().map((adapter) => adapter.code)).toEqual(['upi']);
    expect(resolveRailAdapter({ rail: 'venmo', currency: 'USD' })).toBeNull();
    expect(resolveRailAdapter({ currency: 'INR' })?.code).toBe('upi');
  });
});

describe('CSV export builder', () => {
  it('escapes quotes, newlines, and formula prefixes', () => {
    const csv = buildCsv([
      ['a', 'b,c', 'd"e'],
      ['=SUM(A1)', 'line\nbreak', null],
    ]);
    expect(csv).toBe('a,"b,c","d""e"\r\n\'=SUM(A1),"line\nbreak",\r\n');
  });
});
