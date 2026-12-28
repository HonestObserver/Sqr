import type { Metadata } from 'next';
import { LoginView } from '@/components/auth/LoginView';

export const metadata: Metadata = {
  title: 'Sign in — Sqr',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    error?: string;
    error_description?: string;
  }>;
}) {
  const params = await searchParams;
  const rawNext = params.next ?? '';
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  let initialError: string | null = null;
  if (params.error === 'unconfigured') {
    initialError = 'Supabase is not configured. Add the env vars in .env.local.';
  } else if (params.error === 'callback') {
    const detail = params.error_description?.trim();
    initialError = detail
      ? `Sign-in failed: ${detail}`
      : 'Sign-in failed or the link expired. Try again.';
  } else if (params.error) {
    initialError = 'Sign-in failed or the link expired. Try again.';
  }

  return <LoginView nextPath={nextPath} initialError={initialError} />;
}
