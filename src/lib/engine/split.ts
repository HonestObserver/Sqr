import type { ExpenseSplit, MinorUnit } from './types';

export interface WeightedParticipant {
  memberId: string;
  weight: bigint;
}

export interface ExactSplitInput {
  memberId: string;
  owedMinor: MinorUnit;
}

export interface PercentageSplitInput {
  memberId: string;
  /** Integer basis points; all entries must sum to 10000n. */
  basisPoints: bigint;
}

export interface SharesSplitInput {
  memberId: string;
  shares: bigint;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Largest-remainder (Hamilton) allocation on integer weights.
 * Deterministic tie-break: member_id ASC. No floating-point math.
 */
export function allocateByWeights(
  amountMinor: MinorUnit,
  participants: readonly WeightedParticipant[],
): ExpenseSplit[] {
  if (amountMinor < 0n) {
    throw new RangeError('amountMinor must be non-negative');
  }
  if (participants.length === 0) {
    if (amountMinor === 0n) return [];
    throw new RangeError('participants must not be empty');
  }

  const seen = new Set<string>();
  for (const participant of participants) {
    if (participant.weight < 0n) {
      throw new RangeError('weight must be non-negative');
    }
    if (seen.has(participant.memberId)) {
      throw new Error(`duplicate memberId: ${participant.memberId}`);
    }
    seen.add(participant.memberId);
  }

  const sorted = [...participants].sort((a, b) => compareIds(a.memberId, b.memberId));
  const totalWeight = sorted.reduce((sum, p) => sum + p.weight, 0n);

  if (totalWeight <= 0n) {
    if (amountMinor === 0n) {
      return sorted.map((p) => ({ memberId: p.memberId, owedMinor: 0n }));
    }
    throw new RangeError('total weight must be positive');
  }

  const entries = sorted.map((participant, index) => {
    const numerator = amountMinor * participant.weight;
    return {
      index,
      memberId: participant.memberId,
      base: numerator / totalWeight,
      remainder: numerator % totalWeight,
    };
  });

  const allocated = entries.reduce((sum, entry) => sum + entry.base, 0n);
  const leftover = amountMinor - allocated;

  const order = [...entries].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return compareIds(a.memberId, b.memberId);
  });

  const bonus = new Set<number>();
  for (let i = 0; i < Number(leftover); i += 1) {
    bonus.add(order[i].index);
  }

  return entries.map((entry) => ({
    memberId: entry.memberId,
    owedMinor: entry.base + (bonus.has(entry.index) ? 1n : 0n),
  }));
}

export function splitEqual(amountMinor: MinorUnit, memberIds: readonly string[]): ExpenseSplit[] {
  return allocateByWeights(
    amountMinor,
    memberIds.map((memberId) => ({ memberId, weight: 1n })),
  );
}

export function splitExact(
  amountMinor: MinorUnit,
  entries: readonly ExactSplitInput[],
): ExpenseSplit[] {
  if (amountMinor < 0n) {
    throw new RangeError('amountMinor must be non-negative');
  }
  if (entries.length === 0) {
    if (amountMinor === 0n) return [];
    throw new RangeError('entries must not be empty');
  }

  const seen = new Set<string>();
  let sum = 0n;
  for (const entry of entries) {
    if (entry.owedMinor < 0n) {
      throw new RangeError('owedMinor must be non-negative');
    }
    if (seen.has(entry.memberId)) {
      throw new Error(`duplicate memberId: ${entry.memberId}`);
    }
    seen.add(entry.memberId);
    sum += entry.owedMinor;
  }
  if (sum !== amountMinor) {
    throw new RangeError('exact splits must sum to amountMinor');
  }

  return [...entries]
    .sort((a, b) => compareIds(a.memberId, b.memberId))
    .map((entry) => ({ memberId: entry.memberId, owedMinor: entry.owedMinor }));
}

export function splitPercentage(
  amountMinor: MinorUnit,
  entries: readonly PercentageSplitInput[],
): ExpenseSplit[] {
  if (entries.length === 0) {
    if (amountMinor === 0n) return [];
    throw new RangeError('entries must not be empty');
  }
  let totalBasisPoints = 0n;
  for (const entry of entries) {
    if (entry.basisPoints < 0n || entry.basisPoints > 10000n) {
      throw new RangeError('basisPoints must be in 0..10000');
    }
    totalBasisPoints += entry.basisPoints;
  }
  if (totalBasisPoints !== 10000n) {
    throw new RangeError('percentage splits must sum to 10000 basis points');
  }
  return allocateByWeights(
    amountMinor,
    entries.map((entry) => ({ memberId: entry.memberId, weight: entry.basisPoints })),
  );
}

export function splitShares(
  amountMinor: MinorUnit,
  entries: readonly SharesSplitInput[],
): ExpenseSplit[] {
  if (entries.length === 0) {
    if (amountMinor === 0n) return [];
    throw new RangeError('entries must not be empty');
  }
  for (const entry of entries) {
    if (entry.shares < 0n) {
      throw new RangeError('shares must be non-negative');
    }
  }
  return allocateByWeights(
    amountMinor,
    entries.map((entry) => ({ memberId: entry.memberId, weight: entry.shares })),
  );
}
