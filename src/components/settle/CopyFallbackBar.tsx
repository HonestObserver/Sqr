'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function CopyFallbackBar({
  handle,
  amountFormatted,
}: {
  handle: string;
  amountFormatted: string;
}) {
  const [copied, setCopied] = useState<'handle' | 'amount' | null>(null);
  const hasHandle = handle.trim().length > 0;
  const hasAmount = amountFormatted.trim().length > 0;

  const copy = async (kind: 'handle' | 'amount', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => {
        setCopied((prev) => (prev === kind ? null : prev));
      }, 1800);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        disabled={!hasHandle}
        onClick={() => {
          void copy('handle', handle);
        }}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-elevated px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {copied === 'handle' ? (
          <Check className="h-3.5 w-3.5 text-accent-emerald" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied === 'handle' ? 'UPI ID copied' : hasHandle ? 'Copy UPI ID' : 'No UPI ID'}
      </button>
      <button
        type="button"
        disabled={!hasAmount}
        onClick={() => {
          void copy('amount', amountFormatted);
        }}
        className="tabular-nums inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-elevated px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-ink/40 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {copied === 'amount' ? (
          <Check className="h-3.5 w-3.5 text-accent-emerald" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied === 'amount'
          ? 'Amount copied'
          : hasAmount
            ? `Copy ${amountFormatted}`
            : 'Copy amount'}
      </button>
    </div>
  );
}
