'use client';

import { useEffect, useState } from 'react';

export type DevicePlatform = 'mobile' | 'desktop';

/** Detect mobile vs. desktop on the client for platform-aware pay actions. */
export function useDevicePlatform(): DevicePlatform {
  const [platform, setPlatform] = useState<DevicePlatform>('desktop');

  useEffect(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const mobileUa = /android|iphone|ipad|ipod|mobile|windows phone/i.test(ua);
    const coarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    setPlatform(mobileUa || coarsePointer ? 'mobile' : 'desktop');
  }, []);

  return platform;
}
