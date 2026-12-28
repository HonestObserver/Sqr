import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DPDP_CONSENT_PURPOSES, DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';

type OtpType = 'email' | 'magiclink' | 'signup' | 'recovery' | 'invite' | 'email_change';

/**
 * Auth callback for OAuth, Email Magic Link, and OTP token-hash links.
 * Records DPDP consent for the signed-in profile when `consent=1` is present.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as OtpType | null;
  const consent = url.searchParams.get('consent') === '1';
  const rawNext = url.searchParams.get('next') ?? '/dashboard';
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(new URL('/login?error=unconfigured', url.origin));
  }

  let authError: string | null = null;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authError = error.message;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) authError = error.message;
  } else {
    authError = 'missing code';
  }

  if (authError) {
    return NextResponse.redirect(new URL('/login?error=callback', url.origin));
  }

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (user && consent) {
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

  return NextResponse.redirect(new URL(nextPath, url.origin));
}
