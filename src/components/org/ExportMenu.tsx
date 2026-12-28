'use client';

import { Download } from 'lucide-react';
import { buildCsv } from '@/lib/compliance/exports/csv';
import type {
  ExpenseRow,
  GroupRow,
  SettlementRow,
} from '@/lib/supabase/database.types';

export interface OrgExportData {
  orgName: string;
  groups: GroupRow[];
  expenses: ExpenseRow[];
  settlements: SettlementRow[];
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'org';
}

export function ExportMenu({ data }: { data: OrgExportData }) {
  const groupNames = new Map(data.groups.map((group) => [group.id, group.name]));
  const exportedAt = new Date().toISOString();

  function exportExpenses() {
    const rows: Array<Array<string | number | boolean | null>> = [
      ['exported_at', 'expense_id', 'group_id', 'group_name', 'title', 'amount_minor', 'currency', 'split_type', 'paid_by_member_id', 'incurred_at'],
      ...data.expenses.map((expense) => [
        exportedAt,
        expense.id,
        expense.group_id,
        groupNames.get(expense.group_id) ?? '',
        expense.title,
        expense.amount_minor,
        expense.base_currency,
        expense.split_type,
        expense.paid_by_member_id,
        expense.incurred_at,
      ]),
    ];
    downloadCsv(`sqr-${slugify(data.orgName)}-expenses.csv`, buildCsv(rows));
  }

  function exportSettlements() {
    const rows: Array<Array<string | number | boolean | null>> = [
      ['exported_at', 'settlement_id', 'group_id', 'group_name', 'from_member_id', 'to_member_id', 'amount_minor', 'currency', 'status', 'utr_reference', 'paid_at', 'confirmed_at'],
      ...data.settlements.map((settlement) => [
        exportedAt,
        settlement.id,
        settlement.group_id,
        groupNames.get(settlement.group_id) ?? '',
        settlement.from_member_id,
        settlement.to_member_id,
        settlement.amount_minor,
        settlement.currency,
        settlement.status,
        settlement.utr_reference,
        settlement.paid_at,
        settlement.confirmed_at,
      ]),
    ];
    downloadCsv(`sqr-${slugify(data.orgName)}-settlements.csv`, buildCsv(rows));
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
        Export CSV
      </span>
      <button
        type="button"
        onClick={exportExpenses}
        disabled={data.expenses.length === 0}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5" />
        Expenses
      </button>
      <button
        type="button"
        onClick={exportSettlements}
        disabled={data.settlements.length === 0}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5" />
        Settlements
      </button>
    </div>
  );
}
