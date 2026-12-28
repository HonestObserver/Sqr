'use client';

import { useEffect, useRef } from 'react';
import { getSupabaseBrowserClient } from './client';

const GROUP_TABLES = [
  'groups',
  'group_members',
  'expenses',
  'expense_splits',
  'settlements',
] as const;

const DEBOUNCE_MS = 150;

function useLatestCallback(onChange: () => void) {
  const ref = useRef(onChange);
  useEffect(() => {
    ref.current = onChange;
  }, [onChange]);
  return ref;
}

/**
 * Subscribe to live changes for one group: groups, group_members, expenses,
 * expense_splits, and settlements. RLS filters rows per subscriber.
 */
export function useGroupRealtime(
  groupId: string | null | undefined,
  onChange: () => void,
): void {
  const onChangeRef = useLatestCallback(onChange);

  useEffect(() => {
    if (!groupId) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onChangeRef.current();
      }, DEBOUNCE_MS);
    };

    const channel = supabase
      .channel(`sqr:group:${groupId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'groups', filter: `id=eq.${groupId}` },
        schedule,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        schedule,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `group_id=eq.${groupId}` },
        schedule,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expense_splits' },
        schedule,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'settlements', filter: `group_id=eq.${groupId}` },
        schedule,
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [groupId, onChangeRef]);
}

/**
 * Subscribe to live changes across all accessible groups (dashboard).
 * RLS limits events to rows the signed-in user can read.
 */
export function useGlobalRealtime(enabled: boolean, onChange: () => void): void {
  const onChangeRef = useLatestCallback(onChange);

  useEffect(() => {
    if (!enabled) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        onChangeRef.current();
      }, DEBOUNCE_MS);
    };

    let channel = supabase.channel('sqr:dashboard');
    for (const table of GROUP_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        schedule,
      );
    }
    channel.subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [enabled, onChangeRef]);
}

