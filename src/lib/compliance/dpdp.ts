/**
 * DPDP Act compliance constants and consent helpers.
 * Brand and grievance values come from src/lib/config/site.ts.
 */
import { siteConfig } from '../config/site';

export const DPDP_CONSENT_VERSION = siteConfig.dpdp.consentVersion;
export const DPDP_GRIEVANCE_EMAIL = siteConfig.grievanceEmail;
export const DPDP_GRIEVANCE_OFFICER_NAME = 'Grievance Officer';

export const DPDP_CONSENT_PURPOSES = {
  account: 'Create and operate your Sqr account',
  ledger: 'Record shared expenses, splits, and settlements',
  paymentHandles: 'Show your payment handle to group members for direct payment',
  communications: 'Send service messages and settlement reminders',
} as const;

export type DpdpConsentPurpose = keyof typeof DPDP_CONSENT_PURPOSES;

export interface DpdpConsentRecord {
  profileId: string;
  policyVersion: string;
  purpose: string;
  acceptedAt: string;
}

/** Build a consent_logs insert payload (caller still needs the signed-in profile id). */
export function buildDpdpConsentRecord(
  profileId: string,
  purpose: DpdpConsentPurpose,
  acceptedAt: string = new Date().toISOString(),
): DpdpConsentRecord {
  return {
    profileId,
    policyVersion: DPDP_CONSENT_VERSION,
    purpose: DPDP_CONSENT_PURPOSES[purpose],
    acceptedAt,
  };
}

export const dpdpNotice = {
  title: 'How Sqr handles your data',
  summary:
    'Sqr stores your profile, group ledger entries, and payment handles to run shared expense splitting. Sqr never holds or routes funds.',
  grievanceEmail: DPDP_GRIEVANCE_EMAIL,
  grievanceOfficer: DPDP_GRIEVANCE_OFFICER_NAME,
  rights: [
    'Access and export your data as JSON or CSV.',
    'Correct your display name and payment handles.',
    'Delete your account; ledger entries stay intact under "Deleted Member".',
  ],
} as const;
