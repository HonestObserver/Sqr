'use client';

import { motion } from 'framer-motion';
import type { SettlementViewMode } from '@/hooks/useSettlementView';

const MODES: { value: SettlementViewMode; label: string }[] = [
  { value: 'simplified', label: 'Simplified' },
  { value: 'pairwise', label: 'Pairwise' },
];

export function SettlementModeToggle({
  mode,
  onChange,
}: {
  mode: SettlementViewMode;
  onChange: (mode: SettlementViewMode) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Settlement view mode"
      className="relative inline-flex rounded-lg border border-line bg-surface-elevated p-1"
    >
      {MODES.map((item) => {
        const active = item.value === mode;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className="relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
          >
            {active ? (
              <motion.span
                layoutId="settlement-mode-pill"
                className="absolute inset-0 rounded-md bg-ink"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            ) : null}
            <span className={`relative ${active ? 'text-canvas' : 'text-ink-muted hover:text-ink'}`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
