import { ComponentType, lazy, LazyExoticComponent } from 'react';

const CHUNK_RELOAD_GUARD_KEY = 'diglosa_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('chunkloaderror') ||
    lower.includes('unable to preload css')
  );
}

export async function hardReloadLatestApp(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((name) => name.startsWith('workbox-') || name.startsWith('diglosa-offline-assets-'))
          .map(async (name) => {
            if (name.startsWith('workbox-')) {
              await caches.delete(name).catch(() => false);
              return;
            }
            // In diglosa-offline-assets-*, remove HTML / JS entries so new bundle hashes load fresh
            const cache = await caches.open(name).catch(() => null);
            if (!cache) return;
            const reqs = await cache.keys().catch(() => []);
            await Promise.all(
              reqs.map(async (req) => {
                const res = await cache.match(req).catch(() => undefined);
                const ctype = (res?.headers.get('Content-Type') || '').toLowerCase();
                if (
                  ctype.includes('text/html') ||
                  ctype.includes('javascript') ||
                  /\.js(\?|$)/i.test(req.url) ||
                  /\.html(\?|$)/i.test(req.url)
                ) {
                  await cache.delete(req).catch(() => false);
                }
              }),
            );
          }),
      );
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {
    // ignore cleanup failures and proceed with reload
  }
  window.location.reload();
}

export function tryAutoRecoverChunkError(error: unknown): boolean {
  if (typeof window === 'undefined') return false;
  if (!isChunkLoadError(error)) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  try {
    const lastAt = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
    if (Number.isFinite(lastAt) && Date.now() - lastAt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // continue even if sessionStorage is unavailable
  }

  void hardReloadLatestApp();
  return true;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }
      // Retry once directly in case of a transient network blip
      try {
        return await importer();
      } catch (retryErr) {
        if (tryAutoRecoverChunkError(retryErr)) {
          // Hold suspense cleanly while the page refreshes to the latest build
          return new Promise<{ default: T }>(() => {});
        }
        throw retryErr;
      }
    }
  });
}
