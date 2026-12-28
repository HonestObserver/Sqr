'use client';

import { useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { siteConfig } from '@/lib/config/site';
import { validateGroupName } from '@/lib/groups';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type GroupType = 'group' | 'direct';
type SettlementMode = 'simplified' | 'pairwise';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const;

export function CreateGroupModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<GroupType>('group');
  const [defaultMode, setDefaultMode] = useState<SettlementMode>('simplified');
  const [currency, setCurrency] = useState<string>(siteConfig.defaults.currency);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const validated = validateGroupName(name);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setSaving(true);
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setSaving(false);
      setError('Sign in to create a group.');
      return;
    }

    const { error: rpcError } = await supabase.rpc('create_group', {
      p_name: validated.value,
      p_type: type,
      p_org_id: null,
      p_base_currency: currency,
      p_default_settlement_mode: defaultMode,
    });

    setSaving(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    onCreated();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-group-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="create-group-title" className="text-base font-semibold text-ink">
              Create group
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Personal groups are free forever with zero ads.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close create group modal"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg border border-line p-1.5 text-ink-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="group-name" className="text-xs font-medium text-ink">
              Name
            </label>
            <input
              id="group-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={type === 'direct' ? 'e.g. Priya & You' : 'e.g. Flat 402, Goa Trip'}
              maxLength={80}
              autoFocus
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent-emerald focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="group-type" className="text-xs font-medium text-ink">
                Type
              </label>
              <select
                id="group-type"
                value={type}
                onChange={(event) => setType(event.target.value as GroupType)}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent-emerald focus:outline-none"
              >
                <option value="group">Group</option>
                <option value="direct">1-on-1</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="group-currency" className="text-xs font-medium text-ink">
                Currency
              </label>
              <select
                id="group-currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent-emerald focus:outline-none"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-ink">Default settlement view</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'simplified', label: 'Simplified' },
                  { value: 'pairwise', label: 'Pairwise' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDefaultMode(option.value)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    defaultMode === option.value
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-line bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-line px-3.5 py-2 text-xs font-medium text-ink-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              {saving ? 'Creating…' : 'Create group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
