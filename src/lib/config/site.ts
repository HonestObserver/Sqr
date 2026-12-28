/**
 * Centralized application, branding, and DPDP compliance configuration.
 * All domain and grievance email references must flow through this module
 * so environment-specific values are never hardcoded in components or routes.
 */

const DEFAULT_APP_DOMAIN = 'sqr.app';
const DEFAULT_APP_URL = 'http://localhost:3000';
const DEFAULT_GRIEVANCE_EMAIL = 'grievance@sqr.app';

export const siteConfig = {
  /** Prose/domain name — never include the trailing period here. */
  name: 'Sqr',
  /** Stylized header/logo mark only. */
  logoMark: 'Sqr.',
  tagline: 'Split cleanly. Settle on any app.',
  description:
    'App-agnostic expense splitting and direct settlement. Personal workspaces are free forever with zero ads.',

  domain: process.env.NEXT_PUBLIC_APP_DOMAIN?.trim() || DEFAULT_APP_DOMAIN,
  url: process.env.NEXT_PUBLIC_APP_URL?.trim() || DEFAULT_APP_URL,
  grievanceEmail:
    process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL?.trim() || DEFAULT_GRIEVANCE_EMAIL,

  dpdp: {
    consentVersion: '2026-01-v1',
  },

  features: {
    googleOAuthEnabled: process.env.NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH === 'true',
  },

  defaults: {
    currency: 'INR',
    countryCode: 'IN',
  },
} as const;

export type SiteConfig = typeof siteConfig;
