// import "server-only";

import {
  applyPenalties,
  fetchMergedPullRequests,
  fetchGssocLeaderboard,
  getConfidence,
  getPenalties,
  getScoreBreakdown,
  normalizeRepositoryKey,
  officialProjectSet,
  parseLabels,
  validatePullRequest,
  type Confidence,
  type GithubPullRequest,
  type LeaderboardEntry,
  type ScoredPullRequest,
  type UserAnalysis
} from "@gssoc-tracker/core";

import { isFresh, setCache, getTrackerCache, persistCache } from "./cache";
import { getOfficialProjects } from "./projects";
import { connectToDatabase } from "./db";
import { LeaderboardEntryModel } from "./models";

export async function importOfficialGssocScores(): Promise<{
  imported: number;
  totalContributors: number;
}> {
  console.log("=== [DEBUG] Starting importOfficialGssocScores ===");
  
  await connectToDatabase();
  console.log("✓ Connected to MongoDB");
  
  const { entries: gssocData, allEntries } = await fetchGssocLeaderboard();
  console.log(`✓ Fetched ${allEntries.length} entries from GSSoC`);
  
  let imported = 0;
  const BATCH_SIZE = 1000; // Process 1000 entries at a time!

  // Import ALL entries into MongoDB in batches!
  for (let i = 0; i < allEntries.length; i += BATCH_SIZE) {
    const batch = allEntries.slice(i, i + BATCH_SIZE);
    const operations = [];
    
    for (const entry of batch) {
      if (entry.github_user) {
        const username = entry.github_user;
        operations.push({
          updateOne: {
            filter: { username },
            update: {
              $set: {
                username,
                score: entry.score,
                rank: entry.rank,
                updatedAt: new Date().toISOString()
              },
              $setOnInsert: {
                prCount: 0,
                flaggedPrCount: 0,
                confidence: "MEDIUM",
                confidenceReasons: [
                  "Official GSSoC score imported — GitHub PR scan not run yet."
                ]
              }
            },
            upsert: true
          }
        });
        imported++;
      }
    }

    if (operations.length > 0) {
      console.log(`✓ Processing batch ${Math.floor(i / BATCH_SIZE) + 1} (${operations.length} operations)...`);
      await (LeaderboardEntryModel as any).bulkWrite(operations);
      console.log(`✓ Batch ${Math.floor(i / BATCH_SIZE) + 1} completed!`);
    }
  }

  // Also update our in-memory cache
  const cache = await getTrackerCache();
  console.log("✓ Updating in-memory cache");
  
  for (const entry of allEntries) {
    if (entry.github_user) {
      const username = entry.github_user;
      const key = username.toLowerCase();
      const existing = cache.leaderboard.get(key);
      const updatedAt = new Date().toISOString();

      cache.leaderboard.set(key, {
        username,
        score: entry.score,
        rank: entry.rank,
        trackerScore: existing?.trackerScore,
        prCount: existing?.githubScannedAt ? existing.prCount : 0,
        flaggedPrCount: existing?.githubScannedAt ? existing.flaggedPrCount : 0,
        confidence: existing?.githubScannedAt ? existing.confidence : "MEDIUM",
        confidenceReasons: existing?.githubScannedAt
          ? existing.confidenceReasons
          : ["Official GSSoC score imported — GitHub PR scan not run yet."],
        githubScannedAt: existing?.githubScannedAt,
        updatedAt
      });
    }
  }
  
  console.log(`=== [DEBUG] Finished importOfficialGssocScores - imported ${imported} contributors ===`);
  
  return {
    imported,
    totalContributors: gssocData.total
  };
}

const CONFIDENCE_WEIGHT: Record<Confidence, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
  SUSPICIOUS: 3
};

function ensureValidUsername(username: string): string {
  const normalized = username.trim();
  // Relaxed validation - just ensure non-empty
  if (!normalized) {
    throw new Error("Username cannot be empty.");
  }
  return normalized;
}

function getGithubToken(): string {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (!token) {
    throw new Error("Missing GITHUB_TOKEN. Add a GitHub token in Vercel or .env.local.");
  }

  return token;
}

function scorePullRequest(pr: GithubPullRequest): ScoredPullRequest {
  const parsedLabels = parseLabels(pr.labels);
  const flags = validatePullRequest(pr, parsedLabels);
  const scoreBreakdown = getScoreBreakdown(parsedLabels);
  const penalties = getPenalties(flags);
  const finalScore = applyPenalties(scoreBreakdown.base, penalties);
  const { confidence, reasons } = getConfidence(flags, parsedLabels);

  return {
    ...pr,
    parsedLabels,
    baseScore: scoreBreakdown.base,
    finalScore,
    scoreBreakdown,
    penalties,
    flags,
    confidence,
    confidenceReasons: reasons
  };
}

function aggregateConfidence(prs: ScoredPullRequest[]): Confidence {
  if (prs.length === 0) return "MEDIUM";

  const worst = prs.reduce<Confidence>((current, pr) => {
    return CONFIDENCE_WEIGHT[pr.confidence] > CONFIDENCE_WEIGHT[current]
      ? pr.confidence
      : current;
  }, "HIGH");

  const flaggedRatio = prs.filter((pr) => pr.flags.length > 0).length / prs.length;

  if (worst === "SUSPICIOUS" || flaggedRatio >= 0.5) return "SUSPICIOUS";
  if (worst === "LOW" || flaggedRatio >= 0.25) return "LOW";
  if (worst === "MEDIUM") return "MEDIUM";
  return "HIGH";
}

function aggregateConfidenceReasons(
  prs: ScoredPullRequest[],
  confidence: Confidence
): string[] {
  if (prs.length === 0) {
    return [
      "No merged 2026 PRs matched official GSSoC projects in GitHub search."
    ];
  }

  const reasons = new Set<string>();
  for (const pr of prs) {
    for (const reason of pr.confidenceReasons) {
      reasons.add(reason);
    }
  }

  const flaggedCount = prs.filter((pr) => pr.flags.length > 0).length;
  if (flaggedCount > 0) {
    reasons.add(
      `${flaggedCount} of ${prs.length} scored PR(s) have validation flags.`
    );
  }

  if (confidence === "SUSPICIOUS") {
    reasons.add("Aggregate confidence is SUSPICIOUS due to severe validation signals.");
  } else if (confidence === "LOW") {
    reasons.add("Aggregate confidence is LOW due to multiple warnings across PRs.");
  } else if (confidence === "HIGH" && reasons.size === 0) {
    reasons.add("Approved labels and metadata look consistent across scored PRs.");
  }

  return [...reasons].slice(0, 6);
}

async function rankedEntries(): Promise<LeaderboardEntry[]> {
  const cache = await getTrackerCache();
  return [...cache.leaderboard.values()]
    .sort((a, b) => b.score - a.score || a.username.localeCompare(b.username))
    .map((entry, index) => ({
      ...entry,
      rank: index + 1
    }));
}

async function updateLeaderboard(
  analysis: UserAnalysis,
  options?: { rerankAll?: boolean }
): Promise<UserAnalysis> {
  const cache = await getTrackerCache();
  const key = analysis.username.toLowerCase();
  const existing = cache.leaderboard.get(key);
  const officialScore = existing?.score ?? analysis.totalScore;
  const preservedRank = existing?.rank ?? 0;

  cache.leaderboard.set(key, {
    username: analysis.username,
    score: officialScore,
    trackerScore: analysis.totalScore,
    rank: preservedRank,
    prCount: analysis.officialMergedPrCount,
    flaggedPrCount: analysis.flaggedPrCount,
    confidence: analysis.confidence,
    confidenceReasons: analysis.confidenceReasons,
    githubScannedAt: analysis.generatedAt,
    updatedAt: analysis.generatedAt
  });

  if (options?.rerankAll) {
    const entries = await rankedEntries();
    for (const entry of entries) {
      cache.leaderboard.set(entry.username.toLowerCase(), entry);
    }
    const rank = entries.find((entry) => entry.username.toLowerCase() === key)?.rank;
    return { ...analysis, rank: rank ?? preservedRank };
  }

  return { ...analysis, rank: preservedRank || null };
}

/** Recompute ranks for the full leaderboard (call after bulk scan, not per user). */
export async function rerankAllLeaderboard(): Promise<void> {
  const cache = await getTrackerCache();
  const entries = await rankedEntries();
  for (const entry of entries) {
    cache.leaderboard.set(entry.username.toLowerCase(), entry);
  }
}

export async function getUserAnalysis(usernameInput: string): Promise<UserAnalysis> {
  const username = ensureValidUsername(usernameInput);
  const cacheKey = username.toLowerCase();
  const cache = await getTrackerCache();
  const cached = cache.analyses.get(cacheKey);

  if (isFresh(cached)) {
    return cached.value;
  }

  let pullRequests: any[] = []; // Fallback to empty array if GitHub fetch fails
  let projects: any[] = [];
  
  try {
    const token = getGithubToken();
    [projects, pullRequests] = await Promise.all([
      getOfficialProjects(),
      fetchMergedPullRequests({
        token,
        username,
        year: 2026
      })
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("rate limit") || message.includes("Incomplete PR fetch")) {
      throw error;
    }
    console.warn(`[WARNING] Failed to fetch GitHub data for ${username}, using empty PR list:`, error);
    projects = await getOfficialProjects();
    pullRequests = [];
  }

  const projectKeys = officialProjectSet(projects);
  const officialPullRequests = pullRequests.filter((pr) => {
    const inCatalog = projectKeys.has(
      normalizeRepositoryKey(pr.repository.owner, pr.repository.name)
    );
    if (inCatalog) return true;
    return parseLabels(pr.labels).approved;
  });

  const scoredPrs = officialPullRequests
    .map(scorePullRequest)
    .sort((a, b) => {
      const aDate = a.mergedAt ? new Date(a.mergedAt).getTime() : 0;
      const bDate = b.mergedAt ? new Date(b.mergedAt).getTime() : 0;
      return bDate - aDate;
    });

  const totalScore = scoredPrs.reduce((total, pr) => total + pr.finalScore, 0);
  const flaggedPrCount = scoredPrs.filter((pr) => pr.flags.length > 0).length;
  const confidence = aggregateConfidence(scoredPrs);

  const analysisWithoutRank: UserAnalysis = {
    username,
    totalScore,
    rank: null,
    confidence,
    confidenceReasons: aggregateConfidenceReasons(scoredPrs, confidence),
    mergedPrCount: pullRequests.length,
    officialMergedPrCount: scoredPrs.length,
    skippedPrCount: pullRequests.length - scoredPrs.length,
    flaggedPrCount,
    officialProjectsChecked: projects.length,
    generatedAt: new Date().toISOString(),
    prs: scoredPrs
  };

  const analysis = await updateLeaderboard(analysisWithoutRank);
  cache.analyses.set(cacheKey, setCache(analysis));
  return analysis;
}

export async function getTopLeaderboardEntries(count: number = 10): Promise<LeaderboardEntry[]> {
  const cache = await getTrackerCache();
  return [...cache.leaderboard.values()]
    .sort((a, b) => b.score - a.score || a.username.localeCompare(b.username))
    .slice(0, count)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1
    }));
}

export async function getLeaderboard(page: number = 1, pageSize: number = 100): Promise<{
  entries: LeaderboardEntry[];
  totalPages: number;
  totalEntries: number;
}> {
  const entries = await rankedEntries();
  const totalEntries = entries.length;
  const totalPages = Math.ceil(totalEntries / pageSize);
  const startIndex = (page - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  
  return {
    entries: entries.slice(startIndex, endIndex),
    totalPages,
    totalEntries
  };
}

/** Search API allows ~30 req/min — scan one user at a time by default. */
const DEFAULT_SCAN_CONCURRENCY = 1;
const DEFAULT_CHUNK_DELAY_MS = 2500;

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function countScanQueue(): Promise<{
  pending: number;
  scanned: number;
  total: number;
}> {
  await connectToDatabase();
  const [pending, scanned, total] = await Promise.all([
    LeaderboardEntryModel.countDocuments({
      githubScannedAt: { $exists: false }
    }),
    LeaderboardEntryModel.countDocuments({
      githubScannedAt: { $exists: true, $ne: null }
    }),
    LeaderboardEntryModel.countDocuments({})
  ]);
  return { pending, scanned, total };
}

export async function getUsernamesNeedingScan(limit: number): Promise<string[]> {
  await connectToDatabase();
  const entries = await LeaderboardEntryModel.find({
    githubScannedAt: { $exists: false }
  })
    .sort({ rank: 1, score: -1 })
    .limit(limit)
    .select("username")
    .lean();

  return entries.map((entry) => entry.username);
}

export async function scanLeaderboardUsers(
  usernames: string[],
  options?: {
    persistEvery?: number;
    concurrency?: number;
    chunkDelayMs?: number;
    onProgress?: (done: number, total: number) => void | Promise<void>;
  }
): Promise<{ scanned: number; failed: number }> {
  const persistEvery = options?.persistEvery ?? 25;
  const concurrency = options?.concurrency ?? DEFAULT_SCAN_CONCURRENCY;
  const chunkDelayMs = options?.chunkDelayMs ?? DEFAULT_CHUNK_DELAY_MS;
  let scanned = 0;
  let failed = 0;

  for (let i = 0; i < usernames.length; i += concurrency) {
    const chunk = usernames.slice(i, i + concurrency);
    const results = await Promise.all(
      chunk.map(async (username, index) => {
        await delay(index * 300);
        const userNum = i + index + 1;
        try {
          console.log(`[SCAN] (${userNum}/${usernames.length}) ${username}`);
          await getUserAnalysis(username);
          return true;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (message.includes("rate limit") || message.includes("RATE_LIMIT")) {
            console.warn(`[SCAN] Rate limited on ${username}, pausing 60s...`);
            await delay(60_000);
            try {
              await getUserAnalysis(username);
              return true;
            } catch (retryError) {
              console.error(`[SCAN] Failed ${username} after rate-limit wait:`, retryError);
              return false;
            }
          }
          console.error(`[SCAN] Failed ${username}:`, error);
          return false;
        }
      })
    );

    for (const ok of results) {
      if (ok) scanned++;
      else failed++;
    }

    const done = scanned + failed;
    await options?.onProgress?.(done, usernames.length);

    if (done % persistEvery === 0 || i + concurrency >= usernames.length) {
      await persistCache();
      console.log(`[SCAN] Progress ${done}/${usernames.length} (ok ${scanned}, fail ${failed})`);
    }

    if (i + concurrency < usernames.length) {
      await delay(chunkDelayMs);
    }
  }

  return { scanned, failed };
}

/** Hourly cron batch: scan the next chunk of unscanned contributors. */
export async function runCronScanBatch(): Promise<{
  scanned: number;
  failed: number;
  batchSize: number;
  pending: number;
  scannedTotal: number;
  total: number;
}> {
  const batchSize = Math.min(
    500,
    Math.max(50, parseInt(process.env.CRON_SCAN_BATCH_SIZE ?? "180", 10) || 180)
  );

  const before = await countScanQueue();
  const usernames = await getUsernamesNeedingScan(batchSize);

  if (usernames.length === 0) {
    return {
      scanned: 0,
      failed: 0,
      batchSize: 0,
      pending: before.pending,
      scannedTotal: before.scanned,
      total: before.total
    };
  }

  const { scanned, failed } = await scanLeaderboardUsers(usernames, {
    concurrency: 1,
    persistEvery: 20,
    chunkDelayMs: 2500
  });
  await persistCache();

  const after = await countScanQueue();

  return {
    scanned,
    failed,
    batchSize: usernames.length,
    pending: after.pending,
    scannedTotal: after.scanned,
    total: after.total
  };
}

/** Scan users on a leaderboard page (by official rank order). */
export async function scanLeaderboardPage(
  page: number = 1,
  pageSize: number = 100
): Promise<{ scanned: number; failed: number; total: number }> {
  const { entries } = await getLeaderboard(page, pageSize);
  const usernames = entries.map((e) => e.username);
  const result = await scanLeaderboardUsers(usernames);
  return { ...result, total: usernames.length };
}
