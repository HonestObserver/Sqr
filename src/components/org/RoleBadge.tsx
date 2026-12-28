const ROLE_STYLES: Record<string, string> = {
  owner: 'bg-accent-emerald/15 text-accent-emerald',
  admin: 'bg-accent-emerald/15 text-accent-emerald',
  treasurer: 'bg-accent-amber/15 text-accent-amber',
  auditor: 'bg-surface-elevated text-ink',
  member: 'bg-surface-elevated text-ink-muted',
};

export function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
        ROLE_STYLES[role] ?? 'bg-surface-elevated text-ink-muted'
      }`}
    >
      {role}
    </span>
  );
}
