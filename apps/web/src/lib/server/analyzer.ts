import "server-only";

import {
  applyPenalties,
  fetchMergedPullRequests,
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

import { isFresh, setCache, trackerCache } from "./cache";
import { getOfficialProjects } from "./projects";

const GITHUB_USERNAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

const CONFIDENCE_WEIGHT: Record<Confidence, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
  SUSPICIOUS: 3
};

function ensureValidUsername(username: string): string {
  const normalized = username.trim();

  if (!GITHUB_USERNAME_PATTERN.test(normalized)) {
    throw new Error("Enter a valid GitHub username.");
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

function rankedEntries(): LeaderboardEntry[] {
  return [...trackerCache.leaderboard.values()]
    .sort((a, b) => b.score - a.score || a.username.localeCompare(b.username))
    .map((entry, index) => ({
      ...entry,
      rank: index + 1
    }));
}

function updateLeaderboard(analysis: UserAnalysis): UserAnalysis {
  trackerCache.leaderboard.set(analysis.username.toLowerCase(), {
    username: analysis.username,
    score: analysis.totalScore,
    rank: 0,
    prCount: analysis.officialMergedPrCount,
    flaggedPrCount: analysis.flaggedPrCount,
    confidence: analysis.confidence,
    updatedAt: analysis.generatedAt
  });

  const entries = rankedEntries();
  for (const entry of entries) {
    trackerCache.leaderboard.set(entry.username.toLowerCase(), entry);
  }

  const rank = entries.find(
    (entry) => entry.username.toLowerCase() === analysis.username.toLowerCase()
  )?.rank;

  return {
    ...analysis,
    rank: rank ?? null
  };
}

export async function getUserAnalysis(usernameInput: string): Promise<UserAnalysis> {
  const username = ensureValidUsername(usernameInput);
  const cacheKey = username.toLowerCase();
  const cached = trackerCache.analyses.get(cacheKey);

  if (isFresh(cached)) {
    return cached.value;
  }

  const token = getGithubToken();
  const [projects, pullRequests] = await Promise.all([
    getOfficialProjects(),
    fetchMergedPullRequests({
      token,
      username,
      year: 2026
    })
  ]);

  const projectKeys = officialProjectSet(projects);
  const officialPullRequests = pullRequests.filter((pr) =>
    projectKeys.has(normalizeRepositoryKey(pr.repository.owner, pr.repository.name))
  );

  const scoredPrs = officialPullRequests
    .map(scorePullRequest)
    .sort((a, b) => {
      const aDate = a.mergedAt ? new Date(a.mergedAt).getTime() : 0;
      const bDate = b.mergedAt ? new Date(b.mergedAt).getTime() : 0;
      return bDate - aDate;
    });

  const totalScore = scoredPrs.reduce((total, pr) => total + pr.finalScore, 0);
  const flaggedPrCount = scoredPrs.filter((pr) => pr.flags.length > 0).length;

  const analysisWithoutRank: UserAnalysis = {
    username,
    totalScore,
    rank: null,
    confidence: aggregateConfidence(scoredPrs),
    mergedPrCount: pullRequests.length,
    officialMergedPrCount: scoredPrs.length,
    skippedPrCount: pullRequests.length - scoredPrs.length,
    flaggedPrCount,
    officialProjectsChecked: projects.length,
    generatedAt: new Date().toISOString(),
    prs: scoredPrs
  };

  const analysis = updateLeaderboard(analysisWithoutRank);
  trackerCache.analyses.set(cacheKey, setCache(analysis));
  return analysis;
}

export function getLeaderboard(): LeaderboardEntry[] {
  const entries = rankedEntries();
  for (const entry of entries) {
    trackerCache.leaderboard.set(entry.username.toLowerCase(), entry);
  }
  return entries;
}
