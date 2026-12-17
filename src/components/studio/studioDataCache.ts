"use client";

/**
 * Lightweight Client SWR & In-Flight Request Deduplication Cache for Ruang Redaksi.
 *
 * Eliminates redundant API refetches when switching between studio tabs/subviews,
 * keeps UI transitions 0ms on return visits, and dramatically reduces server/DB load.
 */

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const DEFAULT_FRESH_TTL_MS = 120_000;
const MAX_STALE_TTL_MS = 10 * 60_000;

const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export function getStudioCache<T>(
  key: string,
  freshTtlMs = DEFAULT_FRESH_TTL_MS,
): { data: T; fresh: boolean } | null {
  const entry = store.get(key);
  if (!entry) return null;
  const age = Date.now() - entry.fetchedAt;
  if (age > MAX_STALE_TTL_MS) {
    store.delete(key);
    return null;
  }
  return {
    data: entry.data as T,
    fresh: age < freshTtlMs,
  };
}

export function setStudioCache<T>(key: string, data: T): void {
  store.set(key, { data, fetchedAt: Date.now() });
}

export function invalidateStudioCache(keyOrPrefix: string, isPrefix = false): void {
  if (!isPrefix) {
    store.delete(keyOrPrefix);
    return;
  }
  for (const k of Array.from(store.keys())) {
    if (k.startsWith(keyOrPrefix)) {
      store.delete(k);
    }
  }
}

export function clearStudioCache(): void {
  store.clear();
  inflight.clear();
}

export async function fetchStudioCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: { freshTtlMs?: number; force?: boolean },
): Promise<T> {
  const freshTtlMs = options?.freshTtlMs ?? DEFAULT_FRESH_TTL_MS;
  if (!options?.force) {
    const cached = getStudioCache<T>(key, freshTtlMs);
    if (cached?.fresh) return cached.data;
  }

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = fetcher()
    .then((result) => {
      setStudioCache(key, result);
      return result;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}
