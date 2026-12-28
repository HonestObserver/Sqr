'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { dpdpNotice, DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';
import { validateVpa } from '@/lib/rails/upi';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import type {
  ConsentLogRow,
  PaymentHandleRow,
  ProfileRow,
} from '@/lib/supabase/database.types';

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function PrivacySettingsView() {
  const [loading, setLoading] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [unconfigured, setUnconfigured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [handles, setHandles] = useState<PaymentHandleRow[]>([]);
  const [consentLogs, setConsentLogs] = useState<ConsentLogRow[]>([]);
  const [newHandle, setNewHandle] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setUnconfigured(true);
      setLoading(false);
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setNeedsAuth(true);
      setLoading(false);
      return;
    }
    setProfileId(userData.user.id);
    const [profileRes, handlesRes, consentRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userData.user.id).maybeSingle(),
      supabase
        .from('payment_handles')
        .select('*')
        .eq('profile_id', userData.user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('consent_logs')
        .select('*')
        .eq('profile_id', userData.user.id)
        .order('accepted_at', { ascending: false }),
    ]);
    if (profileRes.error || handlesRes.error || consentRes.error) {
      setError('Could not load your privacy data.');
    } else {
      setProfile(profileRes.data ?? null);
      setHandles(handlesRes.data ?? []);
      setConsentLogs(consentRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const trimmedHandle = newHandle.trim();
  const handleValid = validateVpa(trimmedHandle);

  async function addHandle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!profileId) return;
    if (!handleValid) {
      setError('Enter a valid UPI ID like name@bank.');
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    if (handles.some((handle) => handle.handle_value === trimmedHandle && handle.rail === 'upi')) {
      setError('That UPI ID is already saved.');
      return;
    }
    setSaving(true);
    const { error: insertError } = await supabase.from('payment_handles').insert({
      profile_id: profileId,
      rail: 'upi',
      handle_value: trimmedHandle,
      country_code: 'IN',
      is_default: handles.length === 0,
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setNewHandle('');
    setMessage('UPI ID saved.');
    await load();
  }

  async function makeDefault(handle: PaymentHandleRow) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setError(null);
    setSaving(true);
    const currentDefault = handles.find(
      (item) => item.rail === handle.rail && item.is_default && item.id !== handle.id,
    );
    if (currentDefault) {
      const { error: clearError } = await supabase
        .from('payment_handles')
        .update({ is_default: false })
        .eq('id', currentDefault.id);
      if (clearError) {
        setSaving(false);
        setError(clearError.message);
        return;
      }
    }
    const { error: setErrorRpc } = await supabase
      .from('payment_handles')
      .update({ is_default: true })
      .eq('id', handle.id);
    setSaving(false);
    if (setErrorRpc) {
      setError(setErrorRpc.message);
      return;
    }
    await load();
  }

  async function deleteHandle(handle: PaymentHandleRow) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    if (!window.confirm(`Remove UPI ID ${handle.handle_value}?`)) return;
    setSaving(true);
    const { error: deleteError } = await supabase
      .from('payment_handles')
      .delete()
      .eq('id', handle.id);
    setSaving(false);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    await load();
  }

  async function deleteAccount() {
    const confirmed = window.confirm(
      'Delete your Sqr account? Your payment handles and profile details will be removed. In group ledgers you will show as "Deleted Member". Expenses and balances stay intact for other members. This cannot be undone.',
    );
    if (!confirmed) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch('/api/dpdp/delete', { method: 'POST' });
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !body?.ok) {
        setError(body?.error ?? 'Could not delete the account.');
        setDeleting(false);
        return;
      }
      const supabase = getSupabaseBrowserClient();
      try {
        await supabase?.auth.signOut();
      } catch {
        // Session already invalid after auth user removal.
      }
      window.location.assign('/');
    } catch {
      setError('Could not reach the server. Try again.');
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading privacy settings…
      </div>
    );
  }

  if (unconfigured || needsAuth) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <p className="text-sm font-semibold text-ink">
          {unconfigured ? 'Supabase is not configured' : 'Sign in to manage your privacy data'}
        </p>
        <p className="mt-2 text-xs text-ink-muted">
          {unconfigured
            ? 'Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.'
            : 'Your payment handles, consent history, export, and deletion live here.'}
        </p>
        {!unconfigured ? (
          <Link
            href="/login?next=%2Fsettings%2Fprivacy"
            className="mt-4 inline-flex rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas"
          >
            Sign in
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            Privacy &amp; Data
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage payment handles, review consent, export your data, or delete your account.
          </p>
        </div>
        <Link
          href="/privacy"
          className="text-xs font-medium text-ink-muted underline hover:text-ink"
        >
          Read the full privacy notice
        </Link>
      </div>

      {error ? (
        <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-accent-emerald/30 bg-accent-emerald/10 px-3 py-2 text-xs text-accent-emerald">
          {message}
        </p>
      ) : null}

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Payment handles</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Group members see your default handle so they can render a UPI link or QR for direct
          payment. Sqr never holds funds. Other rails are reserved for Phase 2.
        </p>

        <ul className="mt-3 space-y-2">
          {handles.length === 0 ? (
            <li className="rounded-lg border border-dashed border-line px-3 py-3 text-xs text-ink-muted">
              No payment handles yet. Add a UPI ID to let others pay you.
            </li>
          ) : (
            handles.map((handle) => (
              <li
                key={handle.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink">{handle.handle_value}</p>
                  <p className="text-[11px] uppercase tracking-wide text-ink-muted">
                    {handle.rail}
                    {handle.is_default ? ' · default' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {!handle.is_default ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        void makeDefault(handle);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-ink disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Make default
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Remove ${handle.handle_value}`}
                    disabled={saving}
                    onClick={() => {
                      void deleteHandle(handle);
                    }}
                    className="rounded-md border border-line p-1.5 text-ink-muted hover:text-accent-coral disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))
          )}
        </ul>

        <form onSubmit={addHandle} className="mt-4 space-y-2">
          <label htmlFor="new-upi" className="block text-xs font-medium text-ink-muted">
            Add UPI ID
          </label>
          <div className="flex gap-2">
            <input
              id="new-upi"
              value={newHandle}
              onChange={(event) => setNewHandle(event.target.value)}
              placeholder="name@bank"
              autoComplete="off"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
            />
            <button
              type="submit"
              disabled={saving || !handleValid}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Save
            </button>
          </div>
          <p className="text-[11px] text-ink-muted">
            {trimmedHandle.length === 0
              ? 'Format: name@bank. Validation runs live against the UPI VPA rules.'
              : handleValid
                ? 'Valid UPI ID format.'
                : 'Enter a valid UPI ID like name@bank.'}
          </p>
        </form>
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Consent &amp; grievance</h2>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-canvas p-3">
            <dt className="text-ink-muted">Consent policy version</dt>
            <dd className="mt-1 font-medium text-ink">
              {profile?.dpdp_consent_version ?? DPDP_CONSENT_VERSION}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-canvas p-3">
            <dt className="text-ink-muted">Consent accepted at</dt>
            <dd className="mt-1 font-medium text-ink">
              {formatTimestamp(profile?.dpdp_consent_at ?? null)}
            </dd>
          </div>
          <div className="rounded-lg border border-line bg-canvas p-3">
            <dt className="text-ink-muted">Grievance Officer</dt>
            <dd className="mt-1 font-medium text-ink">{dpdpNotice.grievanceOfficer}</dd>
          </div>
          <div className="rounded-lg border border-line bg-canvas p-3">
            <dt className="text-ink-muted">Grievance email</dt>
            <dd className="mt-1 font-medium text-ink">
              <a href={`mailto:${dpdpNotice.grievanceEmail}`} className="underline">
                {dpdpNotice.grievanceEmail}
              </a>
            </dd>
          </div>
        </dl>
        {consentLogs.length > 0 ? (
          <ul className="mt-3 space-y-1 text-[11px] text-ink-muted">
            {consentLogs.map((log) => (
              <li key={log.id}>
                {log.policy_version} · {log.purpose} · {formatTimestamp(log.accepted_at)}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Export your data</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Download your profile, payment handles, consent logs, memberships, expenses, and
          settlements.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a
            href="/api/dpdp/export"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink hover:border-ink/40"
          >
            <Download className="h-3.5 w-3.5" />
            Download JSON
          </a>
          <a
            href="/api/dpdp/export?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink hover:border-ink/40"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
        </div>
      </section>

      <section className="rounded-xl border border-accent-coral/30 bg-accent-coral/[0.04] p-5">
        <h2 className="text-sm font-semibold text-accent-coral">Delete account</h2>
        <p className="mt-1 text-xs text-ink-muted">
          This wipes your payment handles and profile details. In every group ledger your entries
          stay intact and show as &ldquo;Deleted Member&rdquo;, so balances for other members do
          not change. This cannot be undone.
        </p>
        <button
          type="button"
          disabled={deleting}
          onClick={() => {
            void deleteAccount();
          }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-accent-coral/50 px-3 py-2 text-xs font-medium text-accent-coral transition-colors hover:bg-accent-coral/10 disabled:opacity-50"
        >
          {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Delete my account
        </button>
      </section>
    </div>
  );
}
