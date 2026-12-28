'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { validateInviteCode } from '@/lib/groups';

export function JoinGroupForm({
  compact = false,
  disabled = false,
}: {
  compact?: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setError(null);
    const validated = validateInviteCode(code);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    router.push(`/join/${encodeURIComponent(validated.value)}`);
  }

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            if (error) setError(null);
          }}
          disabled={disabled}
          placeholder="Invite code or link"
          aria-label="Invite code"
          className={`min-w-0 rounded-lg border border-line bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent-emerald focus:outline-none disabled:opacity-50 ${
            compact ? 'h-8 w-36 sm:w-44' : 'h-9 flex-1'
          }`}
        />
        <button
          type="submit"
          disabled={disabled}
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-elevated disabled:opacity-50 ${
            compact ? 'h-8' : 'h-9'
          }`}
        >
          Join
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
      {error ? <p className="text-[11px] text-accent-coral">{error}</p> : null}
    </form>
  );
}
