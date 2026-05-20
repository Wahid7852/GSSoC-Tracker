import "server-only";

import type { LeaderboardEntry, UserAnalysis } from "@gssoc-tracker/core";
import type { OfficialProject } from "@gssoc-tracker/core";

export const CACHE_TTL_MS = 15 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  updatedAt: string;
}

interface GlobalCache {
  analyses: Map<string, CacheEntry<UserAnalysis>>;
  leaderboard: Map<string, LeaderboardEntry>;
  projects?: CacheEntry<OfficialProject[]>;
}

const globalForCache = globalThis as typeof globalThis & {
  __gssocTrackerCache?: GlobalCache;
};

export const trackerCache =
  globalForCache.__gssocTrackerCache ??
  (globalForCache.__gssocTrackerCache = {
    analyses: new Map<string, CacheEntry<UserAnalysis>>(),
    leaderboard: new Map<string, LeaderboardEntry>()
  });

export function isFresh<T>(entry: CacheEntry<T> | undefined): entry is CacheEntry<T> {
  return Boolean(entry && entry.expiresAt > Date.now());
}

export function setCache<T>(value: T): CacheEntry<T> {
  return {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
    updatedAt: new Date().toISOString()
  };
}
