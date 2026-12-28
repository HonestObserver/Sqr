'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, UserCheck, Users } from 'lucide-react';
import { SqrLogo } from '@/components/brand/SqrLogo';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type InvitePreview = {
  group_id: string | null;
  group_name: string;
  group_type: string;
  base_currency: string;
  member_count: number;
  placeholders: Array<{ member_id: string; display_name: string }>;
};

export function JoinView({
  code,
  claimMemberId,
}: {
  code: string;
  claimMemberId: string | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured. Ask the group admin for the invite code.');
      setLoading(false);
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setSignedIn(false);
      setLoading(false);
      return;
    }
    setSignedIn(true);
    const { data, error: rpcError } = await supabase.rpc('preview_group_invite', {
      p_code: code,
    });
    if (rpcError) {
      setError(rpcError.message);
      setPreview(null);
    } else {
      setPreview(data as unknown as InvitePreview);
      setError(null);
    }
    setLoading(false);
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  async function joinGroup() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy('join');
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('join_group_by_code', {
      p_code: code,
    });
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const result = data as { group_id?: string } | null;
    if (result?.group_id) {
      router.push(`/groups/${result.group_id}`);
    } else {
      setError('Joined, but the group id was missing.');
    }
  }

  async function claimPlaceholder(memberId: string) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setBusy(memberId);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('claim_placeholder_member', {
      p_member_id: memberId,
      p_code: code,
    });
    setBusy(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const result = data as { group_id?: string } | null;
    if (result?.group_id) {
      router.push(`/groups/${result.group_id}`);
    } else {
      setError('Claimed, but the group id was missing.');
    }
  }

  const nextParam = `/join/${code}${
    claimMemberId ? `?member=${encodeURIComponent(claimMemberId)}` : ''
  }`;

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="mb-5 flex justify-center">
        <SqrLogo size="lg" />
      </div>
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-xl">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-ink-muted">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Checking invite…
          </div>
        ) : !signedIn ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
              <Users className="h-4 w-4" />
              Group invite · {code}
            </div>
            <h1 className="text-lg font-semibold text-ink">You are invited to split on Sqr</h1>
            <p className="text-sm text-ink-muted">
              Sign in to preview the group, join it, or claim your placeholder member profile.
              {claimMemberId ? ' Your link is set to claim an existing placeholder member.' : ''}
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(nextParam)}`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
            >
              Sign in to continue
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : error && !preview ? (
          <div className="space-y-3">
            <h1 className="text-lg font-semibold text-ink">Invite unavailable</h1>
            <p className="text-sm text-accent-coral">{error}</p>
            <Link href="/dashboard" className="text-xs text-ink-muted underline hover:text-ink">
              Go to dashboard
            </Link>
          </div>
        ) : preview ? (
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
                <Users className="h-4 w-4" />
                {preview.group_type === 'direct' ? '1-on-1 invite' : 'Group invite'}
              </div>
              <h1 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">
                {preview.group_name}
              </h1>
              <p className="mt-1 text-xs text-ink-muted">
                {preview.member_count} {preview.member_count === 1 ? 'member' : 'members'} ·{' '}
                {preview.base_currency}
              </p>
            </div>

            {error ? (
              <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
                {error}
              </p>
            ) : null}

            {preview.placeholders.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-ink-muted">
                  Already in the ledger as a placeholder? Claim your profile:
                </p>
                <ul className="space-y-1.5">
                  {preview.placeholders.map((placeholder) => {
                    const highlighted = placeholder.member_id === claimMemberId;
                    return (
                      <li
                        key={placeholder.member_id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                          highlighted
                            ? 'border-accent-emerald/40 bg-accent-emerald/[0.06]'
                            : 'border-line bg-canvas'
                        }`}
                      >
                        <span className="truncate text-sm text-ink">
                          {placeholder.display_name}
                        </span>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => {
                            void claimPlaceholder(placeholder.member_id);
                          }}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:border-ink/40 disabled:opacity-50"
                        >
                          {busy === placeholder.member_id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                          This is me
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                void joinGroup();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy === 'join' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Join group
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
