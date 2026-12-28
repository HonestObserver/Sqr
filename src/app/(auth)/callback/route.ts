import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DPDP_CONSENT_PURPOSES, DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';

type OtpType = 'email' | 'magiclink' | 'signup' | 'recovery' | 'invite' | 'email_change';

const OTP_TYPES = new Set<string>([
  'email',
  'magiclink',
  'signup',
  'recovery',
  'invite',
  'email_change',
]);

/**
 * Build the /login error redirect. The login page turns these params into a
 * clear message instead of silently bouncing the user back to /dashboard.
 */
function loginErrorUrl(
  origin: string,
  code: string,
  detail: string | null,
  nextPath: string,
): URL {
  const target = new URL('/login', origin);
  target.searchParams.set('error', code);
  if (detail) target.searchParams.set('error_description', detail.slice(0, 300));
  if (nextPath !== '/dashboard') target.searchParams.set('next', nextPath);
  return target;
}

/**
 * Auth callback for OAuth, Email Magic Link, and OTP token-hash links.
 * Records DPDP consent for the signed-in profile when `consent=1` is present.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const rawType = url.searchParams.get('type');
  const providerError = url.searchParams.get('error');
  const providerErrorDescription = url.searchParams.get('error_description');
  const consent = url.searchParams.get('consent') === '1';
  const rawNext = url.searchParams.get('next') ?? '/dashboard';
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  if (providerError) {
    return NextResponse.redirect(
      loginErrorUrl(
        url.origin,
        'callback',
        providerErrorDescription || providerError,
        nextPath,
      ),
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(loginErrorUrl(url.origin, 'unconfigured', null, nextPath));
  }

  let authErrorMessage: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authErrorMessage = error.message;
  } else if (tokenHash) {
    if (!rawType || !OTP_TYPES.has(rawType)) {
      authErrorMessage =
        'The sign-in link has a missing or invalid verification type. Request a new link.';
    } else {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as OtpType,
      });
      if (error) authErrorMessage = error.message;
    }
  } else {
    authErrorMessage =
      'The sign-in link is missing its code or token. Request a new link.';
  }

  if (authErrorMessage) {
    return NextResponse.redirect(
      loginErrorUrl(url.origin, 'callback', authErrorMessage, nextPath),
    );
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;

  if (userError || !user) {
    return NextResponse.redirect(
      loginErrorUrl(
        url.origin,
        'callback',
        userError?.message || 'Could not load your session after sign-in. Try again.',
        nextPath,
      ),
    );
  }

  if (consent) {
    const now = new Date().toISOString();
    const displayName = (
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      'Sqr member'
    )
      .toString()
      .slice(0, 60);

    try {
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
    } catch (consentError) {
      // Never block a valid session on a consent-log write failure.
      console.error('Failed to record DPDP consent during callback', consentError);
    }
  }

  return NextResponse.redirect(new URL(nextPath, url.origin));
}
