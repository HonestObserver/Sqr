import type { NextConfig } from 'next';
import withSerwistInit from '@serwist/next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
  // Public shell assets only; API and cross-origin requests are never precached.
  globPublicPatterns: ['manifest.json', 'icons/**/*.{png,svg}'],
});

export default withSerwist(nextConfig);
