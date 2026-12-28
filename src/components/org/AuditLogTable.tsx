import type { AuditLogRow, GroupRow } from '@/lib/supabase/database.types';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function summarizePayload(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const entries = Object.entries(payload as Record<string, unknown>)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 5)
    .map(([key, value]) => {
      const text =
        typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : JSON.stringify(value);
      return `${key}: ${text.length > 42 ? `${text.slice(0, 39)}…` : text}`;
    });
  return entries.join(' · ');
}

export function AuditLogTable({
  logs,
  groups,
}: {
  logs: AuditLogRow[];
  groups: GroupRow[];
}) {
  const groupNames = new Map(groups.map((group) => [group.id, group.name]));

  if (logs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface px-4 py-8 text-center text-sm text-ink-muted">
        No audit events yet. Expense and settlement writes in org groups appear here.
      </div>
    );
  }

  return (
    <ol className="space-y-2">
      {logs.map((log) => (
        <li key={log.id} className="rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">
                <span className="rounded-md bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                  {log.action}
                </span>{' '}
                <span className="text-ink-muted">·</span> {log.entity_type}
              </p>
              <p className="tabular-nums mt-1 text-xs text-ink-muted">
                {formatDateTime(log.created_at)}
                {log.group_id ? ` · ${groupNames.get(log.group_id) ?? log.group_id}` : ''}
                {log.actor_profile_id ? ` · actor ${log.actor_profile_id.slice(0, 8)}` : ''}
              </p>
              {summarizePayload(log.payload) ? (
                <p className="mt-1 break-words text-[11px] text-ink-muted">
                  {summarizePayload(log.payload)}
                </p>
              ) : null}
            </div>
            <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-medium text-ink-muted">
              Immutable
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
