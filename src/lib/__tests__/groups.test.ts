import { describe, expect, it } from 'vitest';
import {
  normalizeInviteCode,
  validateGroupName,
  validateInviteCode,
} from '@/lib/groups';

describe('group helpers', () => {
  it('normalizes raw invite codes and pasted /join/ URLs', () => {
    expect(normalizeInviteCode('  AB12CD34  ')).toBe('AB12CD34');
    expect(normalizeInviteCode('https://example.com/join/AB12CD34?member=123')).toBe(
      'AB12CD34',
    );
    expect(normalizeInviteCode('/join/trip-2026')).toBe('trip-2026');
    expect(normalizeInviteCode('   ')).toBe('');
  });

  it('validates invite codes strictly', () => {
    expect(validateInviteCode('AB12CD34')).toEqual({ ok: true, value: 'AB12CD34' });
    expect(validateInviteCode('trip_2026-goa')).toEqual({
      ok: true,
      value: 'trip_2026-goa',
    });
    expect(validateInviteCode('   ').ok).toBe(false);
    expect(validateInviteCode('ab').ok).toBe(false);
    expect(validateInviteCode('bad code!').ok).toBe(false);
    expect(validateInviteCode('a'.repeat(65)).ok).toBe(false);
  });

  it('validates group names', () => {
    expect(validateGroupName('  Goa Trip  ')).toEqual({ ok: true, value: 'Goa Trip' });
    expect(validateGroupName('').ok).toBe(false);
    expect(validateGroupName('   ').ok).toBe(false);
    expect(validateGroupName('g'.repeat(81)).ok).toBe(false);
  });
});
