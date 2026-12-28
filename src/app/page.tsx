'use client';

import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import { SqrLogo } from '@/components/brand/SqrLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { siteConfig } from '@/lib/config/site';

const PILLARS = [
  {
    icon: Layers,
    title: 'Dual Settlement Modes',
    description:
      'Toggle between Greedy Simplification and Direct Pairwise views with zero ledger mutation.',
  },
  {
    icon: ArrowRight,
    title: 'App-Agnostic Direct Pay',
    description:
      'UPI deep links on mobile, crisp QR codes on desktop, and 1-tap copy fallback everywhere.',
  },
  {
    icon: ShieldCheck,
    title: 'Zero Custody, Free Personal',
    description:
      'No funds held by Sqr. Personal groups are free forever with zero ads and strict RLS.',
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-10 border-b border-line bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <SqrLogo size="md" />
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted sm:inline-flex">
              M0 Foundation
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-16 sm:px-6 sm:py-24">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="max-w-2xl"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-accent-emerald" />
            <span>{siteConfig.name} Phase 1 · India / UPI</span>
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-[-0.03em] text-ink sm:text-5xl">
            {siteConfig.tagline}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-ink-muted sm:text-lg">
            {siteConfig.description} Settle across GPay, PhonePe, Paytm, BHIM,
            or Cred using integer-accurate paise math and two-step soft
            verification.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <span className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-canvas">
              Engine &amp; Auth next (M1–M2)
            </span>
            <span className="tabular-nums inline-flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink-muted">
              ₹1,240.00 · 0.00 float drift
            </span>
          </div>
        </motion.div>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
          className="mt-14 grid gap-4 sm:grid-cols-3"
        >
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-xl border border-line bg-surface p-5 transition-colors hover:bg-surface-elevated"
              >
                <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-elevated text-ink">
                  <Icon className="h-4 w-4" />
                </div>
                <h2 className="mt-4 text-sm font-semibold text-ink">
                  {pillar.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </motion.section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-6">
          <span>
            {siteConfig.name} · {siteConfig.domain}
          </span>
          <span>Grievance contact: {siteConfig.grievanceEmail}</span>
        </div>
      </footer>
    </div>
  );
}
