/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import {
  NetworkOnly,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/**
 * Never cache non-GET requests, /api/* routes, or cross-origin requests
 * (Supabase auth, REST, RPC and Realtime traffic). Only the public app shell
 * and static assets use the default shell caching strategies.
 */
const networkOnlyBypass: RuntimeCaching = {
  matcher: ({ request, url }) =>
    request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.origin !== self.location.origin,
  handler: new NetworkOnly(),
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [networkOnlyBypass, ...defaultCache],
});

serwist.addEventListeners();
