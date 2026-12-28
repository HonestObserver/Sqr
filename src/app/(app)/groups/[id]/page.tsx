'use client';

import { useParams } from 'next/navigation';
import { GroupView } from '@/components/groups/GroupView';

export default function GroupPage() {
  const params = useParams<{ id: string }>();
  const rawId = params?.id;
  const groupId = Array.isArray(rawId) ? rawId[0] : (rawId ?? '');
  return <GroupView groupId={groupId} />;
}
