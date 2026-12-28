import type { Metadata } from 'next';
import { LoginView } from '@/components/auth/LoginView';

export const metadata: Metadata = {
  title: 'Sign in — Sqr',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const rawNext = params.next ?? '';
  const nextPath =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';
  const initialError =
    params.error === 'unconfigured'
      ? 'Supabase is not configured. Add the env vars in .env.local.'
      : params.error
        ? 'Sign-in failed or the link expired. Try again.'
        : null;
  return <LoginView nextPath={nextPath} initialError={initialError} />;
}
