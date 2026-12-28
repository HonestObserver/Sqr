'use client';

import { useMemo } from 'react';
import { computeNetBalances } from '@/lib/engine/balances';
import { computePairwiseTransfers } from '@/lib/engine/pairwise';
import { simplifyLedger } from '@/lib/engine/simplified';
import type {
  LedgerExpense,
  LedgerMember,
  LedgerSettlement,
  NetBalances,
  TransferEdge,
} from '@/lib/engine/types';

export type SettlementViewMode = 'simplified' | 'pairwise';

export interface SettlementView {
  mode: SettlementViewMode;
  /** Transfers for the active mode. */
  transfers: TransferEdge[];
  simplifiedTransfers: TransferEdge[];
  pairwiseTransfers: TransferEdge[];
  /** Net balances are identical in both modes. */
  netBalances: NetBalances;
}

/**
 * Pure read-time projection: Simplified vs Pairwise is computed in memory from
 * the same ledger inputs. It never mutates database rows.
 */
export function useSettlementView(
  mode: SettlementViewMode,
  members: readonly LedgerMember[],
  expenses: readonly LedgerExpense[],
  settlements: readonly LedgerSettlement[],
): SettlementView {
  const netBalances = useMemo(
    () => computeNetBalances(members, expenses, settlements),
    [members, expenses, settlements],
  );

  const simplifiedTransfers = useMemo(
    () => simplifyLedger(members, expenses, settlements),
    [members, expenses, settlements],
  );

  const pairwiseTransfers = useMemo(
    () => computePairwiseTransfers(members, expenses, settlements),
    [members, expenses, settlements],
  );

  const transfers = mode === 'pairwise' ? pairwiseTransfers : simplifiedTransfers;

  return {
    mode,
    transfers,
    simplifiedTransfers,
    pairwiseTransfers,
    netBalances,
  };
}
