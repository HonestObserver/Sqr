import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  TransferEdge,
} from './types';

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Direct / Pairwise mode: per-pair netted IOUs.
 * Expenses add owed amounts from each participant to the payer.
 * CONFIRMED settlements reduce the debt from payer to payee (equivalently
 * add a reverse edge), preserving cross-mode settled transfers.
 * Result is a pure read-time projection and never mutates inputs.
 */
export function computePairwiseTransfers(
  members: readonly LedgerMember[],
  expenses: readonly LedgerExpense[],
  settlements: readonly LedgerSettlement[],
): TransferEdge[] {
  // Map key `${lowId}::${highId}` -> amount lowId owes highId (can be negative).
  const pairDebts = new Map<string, bigint>();

  const addDebt = (fromId: string, toId: string, amount: bigint): void => {
    if (fromId === toId || amount === 0n) return;
    if (fromId < toId) {
      const key = `${fromId}::${toId}`;
      pairDebts.set(key, (pairDebts.get(key) ?? 0n) + amount);
    } else {
      const key = `${toId}::${fromId}`;
      pairDebts.set(key, (pairDebts.get(key) ?? 0n) - amount);
    }
  };

  for (const expense of expenses) {
    if (expense.isDeleted) continue;
    for (const split of expense.splits) {
      if (split.memberId === expense.paidByMemberId) continue;
      addDebt(split.memberId, expense.paidByMemberId, split.owedMinor);
    }
  }

  for (const settlement of settlements) {
    if (settlement.status !== 'CONFIRMED') continue;
    // from paid to => reduces from's debt to to.
    addDebt(settlement.toMemberId, settlement.fromMemberId, settlement.amountMinor);
  }

  const edges: TransferEdge[] = [];
  const keys = [...pairDebts.keys()].sort((a, b) => compareIds(a, b));
  for (const key of keys) {
    const net = pairDebts.get(key) ?? 0n;
    if (net === 0n) continue;
    const [lowId, highId] = key.split('::');
    if (net > 0n) {
      edges.push({ fromMemberId: lowId, toMemberId: highId, amountMinor: net });
    } else {
      edges.push({ fromMemberId: highId, toMemberId: lowId, amountMinor: -net });
    }
  }

  // Keep deterministic ordering independent of key direction.
  edges.sort((a, b) => {
    const fromCmp = compareIds(a.fromMemberId, b.fromMemberId);
    if (fromCmp !== 0) return fromCmp;
    return compareIds(a.toMemberId, b.toMemberId);
  });

  return edges;
}

/**
 * Net balance per member derived purely from pairwise edges.
 * Used by cross-mode parity checks: every individual's net balance must match
 * across Simplified, Pairwise, and computeNetBalances.
 */
export function netFromTransfers(
  members: readonly LedgerMember[],
  edges: readonly TransferEdge[],
): Record<string, bigint> {
  const net: Record<string, bigint> = {};
  for (const member of members) {
    net[member.id] = 0n;
  }
  for (const edge of edges) {
    if (!(edge.fromMemberId in net)) net[edge.fromMemberId] = 0n;
    if (!(edge.toMemberId in net)) net[edge.toMemberId] = 0n;
    net[edge.fromMemberId] -= edge.amountMinor;
    net[edge.toMemberId] += edge.amountMinor;
  }
  return net;
}

export function pairwiseLedger(
  members: readonly LedgerMember[],
  expenses: readonly LedgerExpense[],
  settlements: readonly LedgerSettlement[],
): TransferEdge[] {
  return computePairwiseTransfers(members, expenses, settlements);
}
