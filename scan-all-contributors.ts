#!/usr/bin/env tsx

import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(__dirname, "./apps/web/.env.local") });

import { refreshRateLimits, logRateLimitStatus } from "@gssoc-tracker/core";

import {
  countScanQueue,
  getUsernamesNeedingScan,
  rerankAllLeaderboard,
  scanLeaderboardUsers
} from "./apps/web/src/lib/server/analyzer";
import { persistCache } from "./apps/web/src/lib/server/cache";

function getGithubToken(): string {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (!token) {
    throw new Error("Missing GITHUB_TOKEN in apps/web/.env.local");
  }
  return token;
}

async function main() {
  const token = getGithubToken();
  await refreshRateLimits(token);
  console.log("[SCAN] GitHub rate limits (PAT):");
  logRateLimitStatus("[SCAN]");

  const force = process.argv.includes("--force");
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? parseInt(limitArg.split("=")[1] ?? "0", 10) : 0;
  const concurrency = parseInt(process.env.SCAN_CONCURRENCY ?? "1", 10) || 1;

  const before = await countScanQueue();
  console.log(
    `[SCAN] Queue: ${before.pending} pending, ${before.scanned} done, ${before.total} total`
  );
  if (before.pending > 0 && !force && !process.argv.includes("--rescan-empty")) {
    console.log(
      `[SCAN] Uses GraphQL (~5000 pts/hr) then REST Search (~30 req/min) per GitHub docs. 1 user at a time. Queue ≈ ${Math.round((before.pending * 45) / 3600)}+ hours.`
    );
  }

  let usernames: string[];
  if (force && limit > 0) {
    const { getTrackerCache } = await import("./apps/web/src/lib/server/cache");
    const cache = await getTrackerCache();
    usernames = Array.from(cache.leaderboard.values())
      .sort((a, b) => a.rank - b.rank || b.score - a.score)
      .slice(0, limit)
      .map((e) => e.username);
    console.log(`[SCAN] Force mode: top ${limit} users`);
  } else if (force) {
    const { getTrackerCache } = await import("./apps/web/src/lib/server/cache");
    const cache = await getTrackerCache();
    usernames = Array.from(cache.leaderboard.values())
      .sort((a, b) => a.rank - b.rank || b.score - a.score)
      .map((e) => e.username);
    console.log(`[SCAN] Force mode: all ${usernames.length} users`);
  } else if (process.argv.includes("--rescan-empty")) {
    const { connectToDatabase } = await import("./apps/web/src/lib/server/db");
    const { LeaderboardEntryModel } = await import("./apps/web/src/lib/server/models");
    await connectToDatabase();
    const entries = await LeaderboardEntryModel.find({
      githubScannedAt: { $exists: true },
      prCount: 0,
      score: { $gte: 100 }
    })
      .sort({ score: -1 })
      .limit(limit > 0 ? limit : 5000)
      .select("username")
      .lean();
    usernames = entries.map((e) => e.username);
    if (usernames.length === 0) {
      console.log(
        "[SCAN] No indexed users with 0 PRs found. Everyone is still unscanned — run without --rescan-empty."
      );
    } else {
      console.log(
        `[SCAN] Re-scanning ${usernames.length} users indexed with 0 PRs (likely bad first pass)`
      );
    }
  } else {
    const fetchLimit = limit > 0 ? limit : before.pending;
    usernames = await getUsernamesNeedingScan(fetchLimit);
    console.log(`[SCAN] Scanning ${usernames.length} unscanned contributors`);
  }

  if (usernames.length === 0) {
    return;
  }

  const startedAt = Date.now();
  const { scanned, failed } = await scanLeaderboardUsers(usernames, {
    concurrency,
    persistEvery: 25,
    chunkDelayMs: 800,
    onProgress: async (done, total) => {
      if (done % 50 === 0 || done === total) {
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
        console.log(`[SCAN] ${done}/${total} (${elapsed}s elapsed)`);
        await refreshRateLimits(token);
        logRateLimitStatus("[SCAN]");
      }
    }
  });

  console.log("[SCAN] Re-ranking leaderboard...");
  await rerankAllLeaderboard();
  await persistCache();
  const after = await countScanQueue();
  const elapsed = ((Date.now() - startedAt) / 1000 / 60).toFixed(1);

  console.log(
    `[SCAN] Done in ${elapsed} min — ok ${scanned}, failed ${failed}, remaining ${after.pending}`
  );
}

main().catch((error) => {
  console.error("[SCAN] Script failed:", error);
  process.exit(1);
});
