'use client';

import { validateUtr } from '@/lib/rails/upi';

export function UtrInput({
  value,
  onChange,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  required: boolean;
}) {
  const trimmed = value.trim();
  const invalid = trimmed.length > 0 && !validateUtr(trimmed);

  return (
    <div className="space-y-1.5">
      <label htmlFor="settle-utr" className="block text-xs font-medium text-ink-muted">
        UTR / Reference ID {required ? '(required)' : '(optional)'}
      </label>
      <input
        id="settle-utr"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 12))}
        inputMode="numeric"
        autoComplete="off"
        placeholder="12-digit UTR"
        aria-invalid={invalid}
        className="tabular-nums w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-ink"
      />
      <p className="text-[11px] text-ink-muted">
        {invalid
          ? 'UTR must be exactly 12 numeric digits.'
          : 'Add the 12-digit UTR from your UPI app so the payee can verify.'}
      </p>
    </div>
  );
}
