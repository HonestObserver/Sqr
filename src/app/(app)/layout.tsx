import Link from 'next/link';
import { SqrLogo } from '@/components/brand/SqrLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-5">
            <Link href="/dashboard" aria-label="Sqr dashboard">
              <SqrLogo size="md" />
            </Link>
            <nav className="flex items-center gap-1">
              <Link
                href="/dashboard"
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-elevated hover:text-ink"
              >
                Dashboard
              </Link>
              <Link
                href="/settings/privacy"
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-elevated hover:text-ink"
              >
                Privacy
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
            >
              Sign in
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
