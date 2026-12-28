'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Mail } from 'lucide-react';
import { DPDP_CONSENT_PURPOSES, DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';
import { siteConfig } from '@/lib/config/site';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

export function LoginView({
  nextPath,
  initialError,
}: {
  nextPath: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<'magic' | 'otp'>('magic');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [message, setMessage] = useState<string | null>(null);

  const googleEnabled = siteConfig.features.googleOAuthEnabled;

  function validate(): string | null {
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return 'Enter a valid email address.';
    }
    if (!consent) {
      return 'Please accept the DPDP consent notice to continue.';
    }
    return null;
  }

  async function sendOtpOrLink(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError(null);
    setMessage(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured. Add the env vars in .env.local.');
      return;
    }
    setLoading(true);
    const cleanEmail = email.trim();
    const redirectTo =
      `${window.location.origin}/callback?next=${encodeURIComponent(nextPath)}&consent=1`;
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: mode === 'magic' ? redirectTo : undefined,
        data: { dpdp_consent_version: DPDP_CONSENT_VERSION },
      },
    });
    setLoading(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }
    if (mode === 'magic') {
      setMessage('Check your inbox for the sign-in link. It expires in a few minutes.');
    } else {
      setOtpSent(true);
      setMessage('We sent a 6-digit sign-in code to your email.');
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    if (!/^\d{6,10}$/.test(otpCode.trim())) {
      setError('Enter the code from your email.');
      return;
    }
    setLoading(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otpCode.trim(),
      type: 'email',
    });
    if (verifyError) {
      setLoading(false);
      setError(verifyError.message);
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (user) {
      const now = new Date().toISOString();
      const displayName = (
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Sqr member'
      )
        .toString()
        .slice(0, 60);
      const { data: existing } = await supabase
        .from('profiles')
        .select('id, dpdp_consent_version')
        .eq('id', user.id)
        .maybeSingle();
      if (!existing) {
        await supabase.from('profiles').insert({
          id: user.id,
          display_name: displayName,
          dpdp_consent_version: DPDP_CONSENT_VERSION,
          dpdp_consent_at: now,
        });
      } else if (existing.dpdp_consent_version !== DPDP_CONSENT_VERSION) {
        await supabase
          .from('profiles')
          .update({ dpdp_consent_version: DPDP_CONSENT_VERSION, dpdp_consent_at: now })
          .eq('id', user.id);
      }
      const { data: existingConsent } = await supabase
        .from('consent_logs')
        .select('id')
        .eq('profile_id', user.id)
        .eq('policy_version', DPDP_CONSENT_VERSION)
        .limit(1)
        .maybeSingle();
      if (!existingConsent) {
        await supabase.from('consent_logs').insert({
          profile_id: user.id,
          policy_version: DPDP_CONSENT_VERSION,
          purpose: DPDP_CONSENT_PURPOSES.account,
          accepted_at: now,
        });
      }
    }
    setLoading(false);
    router.push(nextPath);
  }

  async function signInWithGoogle() {
    setError(null);
    if (!consent) {
      setError('Please accept the DPDP consent notice to continue.');
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured. Add the env vars in .env.local.');
      return;
    }
    const redirectTo =
      `${window.location.origin}/callback?next=${encodeURIComponent(nextPath)}&consent=1`;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (oauthError) setError(oauthError.message);
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold tracking-[-0.02em] text-ink">Sign in to Sqr</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Email magic link or one-time code. Google sign-in stays off until beta.
        </p>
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

      <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-elevated p-1">
        <button
          type="button"
          onClick={() => {
            setMode('magic');
            setOtpSent(false);
            setMessage(null);
          }}
          className={`rounded-md px-2 py-1.5 text-xs font-medium ${
            mode === 'magic' ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Magic link
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('otp');
            setOtpSent(false);
            setMessage(null);
          }}
          className={`rounded-md px-2 py-1.5 text-xs font-medium ${
            mode === 'otp' ? 'bg-ink text-canvas' : 'text-ink-muted hover:text-ink'
          }`}
        >
          Email code
        </button>
      </div>

      <form onSubmit={sendOtpOrLink} className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="block text-xs font-medium text-ink-muted">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
          />
        </div>

        <label className="flex items-start gap-2 rounded-lg border border-line bg-canvas p-3 text-[11px] leading-relaxed text-ink-muted">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-ink"
          />
          <span>
            I agree that Sqr stores my profile, group ledger entries, and payment handles for{' '}
            {DPDP_CONSENT_PURPOSES.account.toLowerCase()} and related ledger purposes under the
            DPDP notice ({DPDP_CONSENT_VERSION}). I can export or delete my data any time. See{' '}
            <Link href="/privacy" className="underline hover:text-ink">
              privacy notice
            </Link>
            .
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mail className="h-4 w-4" />
          )}
          {mode === 'magic' ? 'Send magic link' : 'Send email code'}
        </button>
      </form>

      {mode === 'otp' && otpSent ? (
        <form onSubmit={verifyOtp} className="space-y-3 rounded-lg border border-line bg-canvas p-3">
          <div className="space-y-1.5">
            <label htmlFor="login-otp" className="block text-xs font-medium text-ink-muted">
              6-digit code
            </label>
            <input
              id="login-otp"
              value={otpCode}
              onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 10))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              className="tabular-nums w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-ink"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            Verify code and sign in
          </button>
        </form>
      ) : null}

      {googleEnabled ? (
        <>
          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>
          <button
            type="button"
            onClick={() => {
              void signInWithGoogle();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-ink/40"
          >
            Continue with Google
          </button>
        </>
      ) : null}

      <p className="text-[11px] text-ink-muted">
        <Link href="/dashboard" className="underline hover:text-ink">
          Back to dashboard
        </Link>
      </p>
    </div>
  );
}
