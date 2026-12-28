import type { Metadata } from 'next';
import Link from 'next/link';
import { SqrLogo } from '@/components/brand/SqrLogo';
import { dpdpNotice, DPDP_CONSENT_VERSION } from '@/lib/compliance/dpdp';
import { siteConfig } from '@/lib/config/site';

export const metadata: Metadata = {
  title: `Privacy & DPDP Notice — ${siteConfig.name}`,
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Sqr home">
            <SqrLogo size="md" />
          </Link>
          <Link href="/login" className="text-xs font-medium text-ink-muted hover:text-ink">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            {dpdpNotice.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">{dpdpNotice.summary}</p>
          <p className="mt-2 text-xs text-ink-muted">
            Consent policy version: {DPDP_CONSENT_VERSION} · Brand: {siteConfig.name} (
            {siteConfig.domain})
          </p>
        </div>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">What Sqr stores</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-muted">
            <li>Your display name, avatar URL, default currency, and DPDP consent version.</li>
            <li>Payment handles you add (for example, your UPI ID) so group members can pay you directly.</li>
            <li>Group memberships, expenses, splits, and settlement records.</li>
            <li>Consent logs that record the policy version and time you accepted it.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">Zero custody</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Sqr never holds, routes, or pools funds. Payments happen in your own UPI app through
            client-side links and QR codes. Settlement states are user-attested confirmations, not
            bank verification.
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">Your rights</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-muted">
            {dpdpNotice.rights.map((right) => (
              <li key={right}>{right}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">
            Export or delete your data from the{' '}
            <Link href="/settings/privacy" className="underline hover:text-ink">
              privacy settings page
            </Link>
            .
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">Grievance Officer</h2>
          <p className="mt-2 text-sm text-ink-muted">
            {dpdpNotice.grievanceOfficer} ·{' '}
            <a href={`mailto:${dpdpNotice.grievanceEmail}`} className="underline hover:text-ink">
              {dpdpNotice.grievanceEmail}
            </a>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Contact the Grievance Officer for access, correction, deletion, or consent questions.
          </p>
        </section>
      </main>
    </div>
  );
}
