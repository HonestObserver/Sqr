'use client';

import { useParams } from 'next/navigation';
import { OrgWorkspaceView } from '@/components/org/OrgWorkspaceView';

export default function OrgPage() {
  const params = useParams<{ slug: string }>();
  const rawSlug = params?.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : (rawSlug ?? '');
  return <OrgWorkspaceView slug={slug} />;
}
