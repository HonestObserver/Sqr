import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  NetBalances,
} from './types';

function ensureBalance(balances: NetBalances, memberId: string): void {
  if (!(memberId in balances)) {
    balances[memberId] = 0n;
  }
}

/**
 * Net balance per group_members.id:
 *   netBalance = totalPaid - totalOwed + totalConfirmedSent - totalConfirmedReceived
 *
 * Only CONFIRMED settlements are authoritative. PENDING_CONFIRMATION,
 * DISPUTED, and CANCELLED rows do not alter balances.
 * Soft-deleted expenses are excluded. Deleted and placeholder members remain
 * in the ledger so historical balances never shift.
 */
export function computeNetBalances(
  members: readonly LedgerMember[],
  expenses: readonly LedgerExpense[],
  settlements: readonly LedgerSettlement[],
): NetBalances {
  const balances: NetBalances = {};
  for (const member of members) {
    ensureBalance(balances, member.id);
  }

  for (const expense of expenses) {
    if (expense.isDeleted) continue;
    ensureBalance(balances, expense.paidByMemberId);
    balances[expense.paidByMemberId] += expense.amountMinor;

    for (const split of expense.splits) {
      ensureBalance(balances, split.memberId);
      balances[split.memberId] -= split.owedMinor;
    }
  }

  for (const settlement of settlements) {
    if (settlement.status !== 'CONFIRMED') continue;
    ensureBalance(balances, settlement.fromMemberId);
    ensureBalance(balances, settlement.toMemberId);
    balances[settlement.fromMemberId] += settlement.amountMinor;
    balances[settlement.toMemberId] -= settlement.amountMinor;
  }

  return balances;
}

export function sumBalances(balances: NetBalances): bigint {
  return Object.values(balances).reduce((sum, value) => sum + value, 0n);
}
