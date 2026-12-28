import type { Metadata } from 'next';
import { JoinView } from '@/components/groups/JoinView';
import { siteConfig } from '@/lib/config/site';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const title = `Join a group on ${siteConfig.name}`;
  const description = `You were invited to split expenses and settle directly on ${siteConfig.name}. Invite code: ${code}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: siteConfig.name,
    },
    twitter: { card: 'summary', title, description },
  };
}

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ member?: string }>;
}) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  return <JoinView code={code} claimMemberId={query.member ?? null} />;
}
