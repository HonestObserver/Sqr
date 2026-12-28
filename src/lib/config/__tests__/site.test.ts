import { describe, expect, it } from 'vitest';
import { siteConfig } from '@/lib/config/site';

describe('siteConfig', () => {
  it('uses Sqr for prose name and Sqr. strictly for logo mark', () => {
    expect(siteConfig.name).toBe('Sqr');
    expect(siteConfig.logoMark).toBe('Sqr.');
  });

  it('exposes non-empty domain and grievance email from config/env', () => {
    expect(siteConfig.domain.length).toBeGreaterThan(0);
    expect(siteConfig.grievanceEmail).toContain('@');
  });

  it('defaults to INR and keeps Google OAuth disabled unless explicitly enabled', () => {
    expect(siteConfig.defaults.currency).toBe('INR');
    expect(siteConfig.features.googleOAuthEnabled).toBe(false);
  });
});
