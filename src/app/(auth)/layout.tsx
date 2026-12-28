import Link from 'next/link';
import { SqrLogo } from '@/components/brand/SqrLogo';

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <Link href="/" aria-label="Sqr home" className="mb-6">
        <SqrLogo size="lg" />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-xl">
        {children}
      </div>
    </div>
  );
}
