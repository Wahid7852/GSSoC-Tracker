
// import "server-only";

import type { LeaderboardEntry, UserAnalysis } from "@gssoc-tracker/core";
import type { OfficialProject } from "@gssoc-tracker/core";

import { connectToDatabase } from "./db";
import { LeaderboardEntryModel, UserAnalysisModel } from "./models";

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

async function initializeCache(): Promise<GlobalCache> {
  await connectToDatabase();
  
  const leaderboard = new Map<string, LeaderboardEntry>();
  const BATCH_SIZE = 1000;
  let skip = 0;
  let hasMore = true;

  while (hasMore) {
    const entries = await LeaderboardEntryModel.find()
      .sort({ score: -1 })
      .skip(skip)
      .limit(BATCH_SIZE);

    if (entries.length === 0) {
      hasMore = false;
      break;
    }

    for (const entry of entries) {
      leaderboard.set(entry.username.toLowerCase(), {
        username: entry.username,
        score: entry.score,
        trackerScore: entry.trackerScore,
        rank: entry.rank || 0,
        prCount: entry.prCount,
        flaggedPrCount: entry.flaggedPrCount,
        confidence: entry.confidence,
        confidenceReasons: entry.confidenceReasons ?? [],
        githubScannedAt: entry.githubScannedAt,
        updatedAt: entry.updatedAt
      });
    }

    skip += BATCH_SIZE;
    
    if (entries.length < BATCH_SIZE) {
      hasMore = false;
    }
  }
  
  const analyses = new Map<string, CacheEntry<UserAnalysis>>();
  
  return {
    analyses,
    leaderboard
  };
}

let cacheInitialized = false;

export async function getTrackerCache(): Promise<GlobalCache> {
  if (!cacheInitialized) {
    globalForCache.__gssocTrackerCache = await initializeCache();
    cacheInitialized = true;
  }
  
  return globalForCache.__gssocTrackerCache!;
}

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

export async function persistCache(): Promise<void> {
  const cache = await getTrackerCache();
  
  await connectToDatabase();
  
  // Save leaderboard in batches for better performance
  const entries = Array.from(cache.leaderboard.values());
  const BATCH_SIZE = 1000;
  
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE);
    const operations = batch.map((entry) => ({
      updateOne: {
        filter: { username: entry.username },
        update: { $set: entry },
        upsert: true
      }
    }));
    
    await (LeaderboardEntryModel as any).bulkWrite(operations);
  }
}

