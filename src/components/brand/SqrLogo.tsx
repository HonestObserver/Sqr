import * as React from 'react';

interface SqrLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SqrLogoProps['size']>, string> = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-3xl',
};

/**
 * Stylized header/logo mark for Sqr ("Sqr.").
 * Use `siteConfig.name` ("Sqr") for prose, domains, and legal copy.
 */
export function SqrLogo({ size = 'md', className = '' }: SqrLogoProps) {
  return (
    <span
      aria-label="Sqr"
      className={`inline-flex items-baseline font-semibold tracking-[-0.04em] text-ink select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <span>Sqr</span>
      <span
        aria-hidden="true"
        className="text-accent-emerald ml-[0.02em] font-bold"
      >
        .
      </span>
    </span>
  );
}
