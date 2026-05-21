/**
 * GitHub rate limits (PAT / user token):
 * - REST Search: separate bucket, ~30 requests/min — https://docs.github.com/en/rest/rate-limit/rate-limit
 * - GraphQL: 5,000 points/hour — https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api
 * - REST core: 5,000 requests/hour (projects, rate_limit endpoint, etc.)
 */

const GITHUB_REST_URL = "https://api.github.com";

export type RateLimitResource = "core" | "search" | "graphql";

export interface RateLimitBucket {
  limit: number;
  remaining: number;
  resetAtMs: number;
}

const buckets: Partial<Record<RateLimitResource, RateLimitBucket>> = {};
let lastSearchRequestAt = 0;

/** ~30 search requests/minute for authenticated users. */
const MIN_SEARCH_INTERVAL_MS = 2100;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function githubAuthHeaders(token: string): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "gssoc-tracker/0.1"
  };
}

export function getRateLimitBuckets(): Partial<Record<RateLimitResource, RateLimitBucket>> {
  return { ...buckets };
}

export function applyRateLimitHeaders(response: Response): void {
  const resource = response.headers.get("x-ratelimit-resource");
  const remaining = response.headers.get("x-ratelimit-remaining");
  const limit = response.headers.get("x-ratelimit-limit");
  const reset = response.headers.get("x-ratelimit-reset");

  if (!remaining || !limit || !reset) return;

  const bucket: RateLimitBucket = {
    limit: Number.parseInt(limit, 10),
    remaining: Number.parseInt(remaining, 10),
    resetAtMs: Number.parseInt(reset, 10) * 1000
  };

  if (resource === "search") {
    buckets.search = bucket;
  } else if (resource === "graphql") {
    buckets.graphql = bucket;
  } else {
    buckets.core = bucket;
  }
}

/** GET /rate_limit does not count against quota. */
export async function refreshRateLimits(token: string): Promise<void> {
  const response = await fetch(`${GITHUB_REST_URL}/rate_limit`, {
    headers: githubAuthHeaders(token)
  });

  if (!response.ok) {
    return;
  }

  const data = (await response.json()) as {
    resources?: Record<string, { limit: number; remaining: number; reset: number }>;
  };

  for (const key of ["core", "search", "graphql"] as const) {
    const resource = data.resources?.[key];
    if (!resource) continue;
    buckets[key] = {
      limit: resource.limit,
      remaining: resource.remaining,
      resetAtMs: resource.reset * 1000
    };
  }
}

export function logRateLimitStatus(prefix = "[RATE]"): void {
  for (const name of ["search", "graphql", "core"] as const) {
    const bucket = buckets[name];
    if (!bucket) continue;
    const resetIn = Math.max(0, Math.round((bucket.resetAtMs - Date.now()) / 1000));
    console.log(
      `${prefix} ${name}: ${bucket.remaining}/${bucket.limit} remaining (resets in ${resetIn}s)`
    );
  }
}

async function waitUntilReset(bucket: RateLimitBucket, label: string): Promise<void> {
  const waitMs = Math.max(0, bucket.resetAtMs - Date.now()) + 1500;
  console.warn(
    `[RATE] ${label} exhausted (${bucket.remaining}/${bucket.limit}), waiting ${Math.round(waitMs / 1000)}s for reset`
  );
  await sleep(waitMs);
}

export function retryAfterMs(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  if (header) {
    const seconds = Number.parseInt(header, 10);
    if (!Number.isNaN(seconds)) return seconds * 1000;
  }

  const reset = response.headers.get("x-ratelimit-reset");
  if (reset) {
    const resetMs = Number.parseInt(reset, 10) * 1000 - Date.now();
    if (resetMs > 0 && resetMs < 600_000) return resetMs + 1000;
  }

  return Math.min(120_000, 15_000 * (attempt + 1));
}

/** Before REST /search/issues (dedicated 30/min bucket). */
export async function waitForSearchSlot(token: string): Promise<void> {
  const search = buckets.search;
  if (search && search.remaining <= 2) {
    await waitUntilReset(search, "REST Search");
    await refreshRateLimits(token);
  }

  const elapsed = Date.now() - lastSearchRequestAt;
  if (elapsed < MIN_SEARCH_INTERVAL_MS) {
    await sleep(MIN_SEARCH_INTERVAL_MS - elapsed);
  }
  lastSearchRequestAt = Date.now();
}

/** Before GraphQL API calls (~5000 points/hour; ~1 point per PR search page). */
export async function waitForGraphqlSlot(token: string): Promise<void> {
  const graphql = buckets.graphql;
  if (graphql && graphql.remaining <= 20) {
    await waitUntilReset(graphql, "GraphQL");
    await refreshRateLimits(token);
  }

  await sleep(350);
}
