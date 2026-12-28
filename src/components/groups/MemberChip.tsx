import type { GroupMemberRow } from '@/lib/supabase/database.types';

export function MemberChip({
  member,
  isYou,
}: {
  member: GroupMemberRow;
  isYou: boolean;
}) {
  const initial = member.display_name.trim().charAt(0).toUpperCase() || '?';
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-elevated py-1 pl-1 pr-2.5 text-xs">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-canvas">
        {initial}
      </span>
      <span className="font-medium text-ink">
        {member.display_name}
        {isYou ? ' (You)' : ''}
      </span>
      {member.status === 'placeholder' ? (
        <span className="rounded bg-accent-amber/15 px-1.5 py-0.5 text-[10px] font-medium text-accent-amber">
          Placeholder
        </span>
      ) : null}
      {member.status === 'deleted' ? (
        <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
          Deleted
        </span>
      ) : null}
      {member.status === 'left' ? (
        <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
          Left
        </span>
      ) : null}
    </span>
  );
}
