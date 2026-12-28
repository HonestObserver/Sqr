import type { Metadata } from 'next';
import { DashboardView } from '@/components/dashboard/DashboardView';

export const metadata: Metadata = {
  title: 'Dashboard — Sqr',
};

export default function DashboardPage() {
  return <DashboardView />;
}
