/**
 * Core ledger types for the Sqr deterministic engine.
 * Pure TypeScript only: no React, Next.js, or Supabase imports.
 * All monetary values are bigint minor units (paise/cents).
 */

export type MinorUnit = bigint;

export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';

export type MemberStatus = 'active' | 'placeholder' | 'left' | 'deleted';

export type SettlementStatus =
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'CANCELLED';

export interface LedgerMember {
  /** group_members.id — never auth.users.id. */
  id: string;
  displayName: string;
  status: MemberStatus;
}

export interface ExpenseSplit {
  memberId: string;
  owedMinor: MinorUnit;
}

export interface LedgerExpense {
  id: string;
  title?: string;
  /** group_members.id of the payer. */
  paidByMemberId: string;
  amountMinor: MinorUnit;
  currency?: string;
  splitType?: SplitType;
  splits: readonly ExpenseSplit[];
  /** Soft-deleted expenses are excluded from balances. */
  isDeleted?: boolean;
}

export interface LedgerSettlement {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: MinorUnit;
  status: SettlementStatus;
}

export interface TransferEdge {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: MinorUnit;
}

export type NetBalances = Record<string, MinorUnit>;
