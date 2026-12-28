import type { Metadata } from 'next';
import { PrivacySettingsView } from '@/components/settings/PrivacySettingsView';

export const metadata: Metadata = {
  title: 'Privacy & Data — Sqr',
};

export default function PrivacySettingsPage() {
  return <PrivacySettingsView />;
}
