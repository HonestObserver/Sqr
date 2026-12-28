import { AppHeader } from '@/components/auth/AppHeader';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let initialUserEmail: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      initialUserEmail = data.user?.email ?? null;
    }
  } catch {
    initialUserEmail = null;
  }

  return (
    <div className="min-h-screen bg-canvas">
      <AppHeader initialUserEmail={initialUserEmail} />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
