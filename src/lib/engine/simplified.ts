import { computeNetBalances } from './balances';
import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  NetBalances,
  TransferEdge,
} from './types';

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Greedy O(n log n) min-cash-flow simplification.
 * Matches the largest creditor with the largest debtor each step.
 * Deterministic tie-break: member_id ASC.
 */
export function simplifyBalances(balances: NetBalances): TransferEdge[] {
  const creditors = Object.entries(balances)
    .filter(([, net]) => net > 0n)
    .map(([memberId, net]) => ({ memberId, remaining: net }))
    .sort((a, b) => {
      if (a.remaining !== b.remaining) return a.remaining > b.remaining ? -1 : 1;
      return compareIds(a.memberId, b.memberId);
    });

  const debtors = Object.entries(balances)
    .filter(([, net]) => net < 0n)
    .map(([memberId, net]) => ({ memberId, remaining: abs(net) }))
    .sort((a, b) => {
      if (a.remaining !== b.remaining) return a.remaining > b.remaining ? -1 : 1;
      return compareIds(a.memberId, b.memberId);
    });

  const edges: TransferEdge[] = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i];
    const debtor = debtors[j];
    const amount = creditor.remaining < debtor.remaining ? creditor.remaining : debtor.remaining;

    if (amount > 0n) {
      edges.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: amount,
      });
    }

    creditor.remaining -= amount;
    debtor.remaining -= amount;
    if (creditor.remaining === 0n) i += 1;
    if (debtor.remaining === 0n) j += 1;
  }

  return edges;
}

export function simplifyLedger(
  members: readonly LedgerMember[],
  expenses: readonly LedgerExpense[],
  settlements: readonly LedgerSettlement[],
): TransferEdge[] {
  return simplifyBalances(computeNetBalances(members, expenses, settlements));
}
