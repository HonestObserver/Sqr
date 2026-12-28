import { formatMinor } from '@/lib/engine/currency';

export function BalanceSummaryCard({
  title,
  subtitle,
  amountMinor,
  currency,
  tone,
}: {
  title: string;
  subtitle: string;
  amountMinor: bigint;
  currency: string;
  tone: 'owe' | 'owed';
}) {
  const toneClass = tone === 'owed' ? 'text-accent-emerald' : 'text-accent-amber';
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{title}</p>
      <p className={`tabular-nums mt-2 text-3xl font-semibold tracking-[-0.03em] ${toneClass}`}>
        {formatMinor(amountMinor, currency)}
      </p>
      <p className="mt-2 text-xs text-ink-muted">{subtitle}</p>
    </section>
  );
}
