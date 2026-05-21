import type { GithubPullRequest, OfficialProject, GssocLeaderboardResponse } from "./types";
import {
  applyRateLimitHeaders,
  githubAuthHeaders,
  retryAfterMs,
  waitForGraphqlSlot,
  waitForSearchSlot
} from "./github-rate-limit";

const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";
const GITHUB_REST_URL = "https://api.github.com";
const GSSOC_PROJECTS_URL = "https://gssoc.girlscript.org/projects";
const GSSOC_PROJECTS_API_URL = "https://gssoc.girlscript.org/api/projects";
const GSSOC_LEADERBOARD_URL = "https://gssoc.girlscript.org/leaderboard";
const GSSOC_LEADERBOARD_API_URL = "https://gssoc.girlscript.org/api/leaderboard";

interface SearchResponse {
  data?: {
    search: {
      issueCount: number;
      pageInfo: {
        hasNextPage: boolean;
        endCursor?: string | null;
      };
      nodes: Array<GraphqlPullRequest | null>;
    };
  };
  errors?: Array<{ message: string }>;
}

interface GraphqlPullRequest {
  id: string;
  number: number;
  title: string;
  url: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  mergedAt?: string | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  author?: { login: string } | null;
  mergedBy?: { login: string } | null;
  labels?: {
    nodes?: Array<{ name: string } | null> | null;
  } | null;
  reviews?: {
    nodes?: Array<{ author?: { login: string } | null } | null> | null;
  } | null;
  repository: {
    name: string;
    nameWithOwner: string;
    url: string;
    createdAt: string;
    stargazerCount: number;
    isFork: boolean;
    owner: { login: string };
    primaryLanguage?: {
      name: string;
      color?: string | null;
    } | null;
  };
}

interface GssocProjectsApiResponse {
  projects?: Array<{
    repo_url?: string | null;
    owner_repo?: string | null;
  }>;
}

export interface FetchPullRequestsOptions {
  token: string;
  username: string;
  year?: number;
  maxPages?: number;
}

export function normalizeRepositoryKey(owner: string, name: string): string {
  return `${owner.toLowerCase()}/${name.toLowerCase().replace(/\.git$/, "")}`;
}

export function officialProjectSet(projects: OfficialProject[]): Set<string> {
  return new Set(projects.map((project) => normalizeRepositoryKey(project.owner, project.name)));
}

function uniqueProjects(projects: OfficialProject[]): OfficialProject[] {
  const seen = new Set<string>();
  const result: OfficialProject[] = [];

  for (const project of projects) {
    const key = normalizeRepositoryKey(project.owner, project.name);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(project);
  }

  return result.sort((a, b) =>
    normalizeRepositoryKey(a.owner, a.name).localeCompare(normalizeRepositoryKey(b.owner, b.name))
  );
}

function fromGithubUrl(url: string): OfficialProject | null {
  const decoded = decodeURIComponent(url);
  const match = decoded.match(
    /https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/i
  );

  if (!match?.[1] || !match[2]) return null;

  const owner = match[1];
  const name = match[2].replace(/[#?"'<>/].*$/, "").replace(/\.git$/, "");
  if (!owner || !name) return null;

  return {
    owner,
    name,
    url: `https://github.com/${owner}/${name}`,
    source: "gssoc-projects-page"
  };
}

function fromOwnerRepo(ownerRepo: string): OfficialProject | null {
  const [owner, repo] = ownerRepo.trim().replace(/^\/+|\/+$/g, "").split("/");
  if (!owner || !repo) return null;

  const name = repo.replace(/\.git$/, "");

  return {
    owner,
    name,
    url: `https://github.com/${owner}/${name}`,
    source: "gssoc-projects-page"
  };
}

function extractProjectsFromText(text: string): OfficialProject[] {
  const projects: OfficialProject[] = [];
  const directRegex =
    /https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/g;
  const encodedRegex =
    /https?%3A%2F%2Fgithub\.com%2F[A-Za-z0-9_.-]+%2F[A-Za-z0-9_.-]+/gi;

  for (const match of text.matchAll(directRegex)) {
    const project = fromGithubUrl(match[0]);
    if (project) projects.push(project);
  }

  for (const match of text.matchAll(encodedRegex)) {
    const project = fromGithubUrl(match[0]);
    if (project) projects.push(project);
  }

  return projects;
}

async function fetchProjectsApi(): Promise<OfficialProject[]> {
  const response = await fetch(GSSOC_PROJECTS_API_URL, {
    headers: {
      "user-agent": "gssoc-tracker/0.1",
      accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch GSSoC projects API: ${response.status}`);
  }

  const payload = (await response.json()) as GssocProjectsApiResponse;
  const projects: OfficialProject[] = [];

  for (const item of payload.projects ?? []) {
    if (item.repo_url) {
      const project = fromGithubUrl(item.repo_url);
      if (project) {
        projects.push(project);
        continue;
      }
    }

    if (item.owner_repo) {
      const project = fromOwnerRepo(item.owner_repo);
      if (project) projects.push(project);
    }
  }

  return projects;
}

export async function fetchOfficialProjects(): Promise<OfficialProject[]> {
  const response = await fetch(GSSOC_PROJECTS_URL, {
    headers: {
      "user-agent": "gssoc-tracker/0.1",
      accept: "text/html,application/xhtml+xml"
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch official GSSoC projects: ${response.status}`);
  }

  const html = await response.text();
  const projects = extractProjectsFromText(html);

  if (html.includes("/api/projects") || projects.length === 0) {
    try {
      projects.push(...(await fetchProjectsApi()));
    } catch (error) {
      if (projects.length === 0) {
        throw error;
      }
    }
  }

  return uniqueProjects(projects);
}

const LEADERBOARD_PAGE_CONCURRENCY = 6;
const LEADERBOARD_MAX_RETRIES = 3;
const MAX_CONSECUTIVE_EMPTY_PAGES = 5;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchLeaderboardPage(page: number): Promise<GssocLeaderboardResponse | null> {
  const url = new URL(GSSOC_LEADERBOARD_API_URL);
  if (page > 1) {
    url.searchParams.set("page", page.toString());
  }

  for (let attempt = 0; attempt < LEADERBOARD_MAX_RETRIES; attempt++) {
    const response = await fetch(url.toString(), {
      headers: {
        "user-agent": "gssoc-tracker/0.1",
        accept: "application/json"
      }
    });

    if (response.status === 429) {
      await delay(1000 * (attempt + 1));
      continue;
    }

    if (!response.ok) {
      console.warn(`Failed to fetch page ${page}: ${response.status}`);
      return null;
    }

    return (await response.json()) as GssocLeaderboardResponse;
  }

  console.warn(`Failed to fetch page ${page} after ${LEADERBOARD_MAX_RETRIES} retries`);
  return null;
}

async function fetchLeaderboardPagesParallel(
  pageNumbers: number[]
): Promise<Map<number, GssocLeaderboardResponse>> {
  const results = new Map<number, GssocLeaderboardResponse>();

  for (let i = 0; i < pageNumbers.length; i += LEADERBOARD_PAGE_CONCURRENCY) {
    const chunk = pageNumbers.slice(i, i + LEADERBOARD_PAGE_CONCURRENCY);
    const chunkResults = await Promise.all(
      chunk.map(async (page) => {
        const payload = await fetchLeaderboardPage(page);
        return { page, payload };
      })
    );

    for (const { page, payload } of chunkResults) {
      if (payload) {
        results.set(page, payload);
      }
    }
  }

  return results;
}

export async function fetchGssocLeaderboard(_options?: {
  page?: number;
  limit?: number;
}): Promise<{
  entries: GssocLeaderboardResponse;
  usernames: string[];
  allUsernames: string[];
  allEntries: Array<{
    github_user?: string | null;
    score: number;
    rank: number;
  }>;
}> {
  console.log("=== [DEBUG] fetchGssocLeaderboard starting ===");

  const allEntries: Array<{
    github_user?: string | null;
    score: number;
    rank: number;
  }> = [];
  const usernames = new Set<string>();

  const firstPage = await fetchLeaderboardPage(1);
  if (!firstPage) {
    throw new Error("Failed to fetch any pages from GSSoC leaderboard");
  }

  const totalPages = firstPage.pages;
  console.log(`[DEBUG] Leaderboard has ${totalPages} pages, ${firstPage.total} total contributors`);

  const pagePayloads = new Map<number, GssocLeaderboardResponse>([[1, firstPage]]);

  if (totalPages > 1) {
    const remainingPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
    const parallelResults = await fetchLeaderboardPagesParallel(remainingPages);
    for (const [page, payload] of parallelResults) {
      pagePayloads.set(page, payload);
    }
  }

  let consecutiveEmptyPages = 0;

  for (let page = 1; page <= totalPages; page++) {
    const payload = pagePayloads.get(page);
    if (!payload) {
      consecutiveEmptyPages++;
      if (consecutiveEmptyPages >= MAX_CONSECUTIVE_EMPTY_PAGES) {
        console.log("[DEBUG] Too many consecutive empty/missing pages, stopping early");
        break;
      }
      continue;
    }

    const leaderboardEntries = Array.isArray(payload.participants) ? payload.participants : [];
    console.log(`[DEBUG] Page ${page}: ${leaderboardEntries.length} participants`);

    if (leaderboardEntries.length === 0) {
      consecutiveEmptyPages++;
      if (consecutiveEmptyPages >= MAX_CONSECUTIVE_EMPTY_PAGES) {
        console.log("[DEBUG] Too many consecutive empty pages, stopping early");
        break;
      }
      continue;
    }

    consecutiveEmptyPages = 0;
    allEntries.push(...leaderboardEntries);

    for (const entry of leaderboardEntries) {
      if (entry.github_user) {
        usernames.add(entry.github_user);
      }
    }
  }

  console.log("=== [DEBUG] fetchGssocLeaderboard done ===");
  console.log(`[DEBUG] Total entries:`, allEntries.length);
  console.log(`[DEBUG] Unique usernames:`, usernames.size);

  return {
    entries: firstPage,
    usernames: Array.from(usernames),
    allUsernames: Array.from(usernames),
    allEntries
  };
}

const SEARCH_QUERY = /* GraphQL */ `
  query SearchMergedPullRequests($query: String!, $cursor: String) {
    search(type: ISSUE, query: $query, first: 100, after: $cursor) {
      issueCount
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ... on PullRequest {
          id
          number
          title
          url
          state
          isDraft
          createdAt
          updatedAt
          closedAt
          mergedAt
          additions
          deletions
          changedFiles
          author {
            login
          }
          mergedBy {
            login
          }
          labels(first: 50) {
            nodes {
              name
            }
          }
          reviews(first: 50) {
            nodes {
              author {
                login
              }
            }
          }
          repository {
            name
            nameWithOwner
            url
            createdAt
            stargazerCount
            isFork
            owner {
              login
            }
            primaryLanguage {
              name
              color
            }
          }
        }
      }
    }
  }
`;

function toPullRequest(node: GraphqlPullRequest): GithubPullRequest {
  return {
    id: node.id,
    number: node.number,
    title: node.title,
    url: node.url,
    state: node.state,
    isDraft: node.isDraft,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    closedAt: node.closedAt,
    mergedAt: node.mergedAt,
    additions: node.additions,
    deletions: node.deletions,
    changedFiles: node.changedFiles,
    authorLogin: node.author?.login ?? "unknown",
    mergedByLogin: node.mergedBy?.login,
    reviewAuthorLogins:
      node.reviews?.nodes
        ?.map((review) => review?.author?.login)
        .filter((login): login is string => Boolean(login)) ?? [],
    labels:
      node.labels?.nodes
        ?.map((label) => label?.name)
        .filter((name): name is string => Boolean(name)) ?? [],
    repository: {
      owner: node.repository.owner.login,
      name: node.repository.name,
      nameWithOwner: node.repository.nameWithOwner,
      url: node.repository.url,
      createdAt: node.repository.createdAt,
      stargazerCount: node.repository.stargazerCount,
      isFork: node.repository.isFork,
      primaryLanguage: node.repository.primaryLanguage
    }
  };
}

interface RestSearchIssue {
  id: number;
  node_id: string;
  number: number;
  title: string;
  html_url: string;
  state: string;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  draft?: boolean;
  labels: Array<{ name: string }>;
  user: { login: string };
  pull_request?: { merged_at?: string | null };
  repository_url: string;
}

interface RestSearchResponse {
  total_count: number;
  incomplete_results: boolean;
  items: RestSearchIssue[];
}

function parseOwnerRepoFromUrl(repositoryUrl: string): { owner: string; name: string } | null {
  const match = repositoryUrl.match(/\/repos\/([^/]+)\/([^/]+)/i);
  if (!match?.[1] || !match[2]) return null;
  return { owner: match[1], name: match[2] };
}

function restIssueToPullRequest(issue: RestSearchIssue, authorLogin: string): GithubPullRequest | null {
  const mergedAt = issue.pull_request?.merged_at;
  if (!mergedAt) return null;

  const repo = parseOwnerRepoFromUrl(issue.repository_url);
  if (!repo) return null;

  const { owner, name } = repo;

  return {
    id: issue.node_id,
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    state: "MERGED",
    isDraft: Boolean(issue.draft),
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    closedAt: issue.closed_at ?? null,
    mergedAt,
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    authorLogin: issue.user?.login ?? authorLogin,
    mergedByLogin: null,
    reviewAuthorLogins: [],
    labels: issue.labels.map((label) => label.name),
    repository: {
      owner,
      name,
      nameWithOwner: `${owner}/${name}`,
      url: `https://github.com/${owner}/${name}`,
      createdAt: "2020-01-01T00:00:00Z",
      stargazerCount: 0,
      isFork: false,
      primaryLanguage: null
    }
  };
}

async function fetchMergedPullRequestsRest({
  token,
  username,
  year = 2026,
  maxPages = 10
}: FetchPullRequestsOptions): Promise<GithubPullRequest[]> {
  const q = `is:pr author:${username} merged:${year}-01-01..${year}-12-31`;
  const pullRequests: GithubPullRequest[] = [];
  const MAX_RETRIES = 5;
  let totalCount: number | null = null;

  for (let page = 1; page <= maxPages; page++) {
    const url = new URL(`${GITHUB_REST_URL}/search/issues`);
    url.searchParams.set("q", q);
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", page.toString());

    let response: Response | null = null;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      await waitForSearchSlot(token);

      response = await fetch(url.toString(), {
        headers: githubAuthHeaders(token)
      });

      applyRateLimitHeaders(response);

      if (response.ok) {
        break;
      }

      const retryable =
        response.status === 403 ||
        response.status === 429 ||
        response.status === 502 ||
        response.status === 503;

      if (retryable && attempt < MAX_RETRIES - 1) {
        const waitMs = retryAfterMs(response, attempt);
        console.warn(
          `[WARNING] GitHub REST Search ${response.status} for ${username} page ${page}, waiting ${Math.round(waitMs / 1000)}s (retry ${attempt + 1}/${MAX_RETRIES})`
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      break;
    }

    if (!response?.ok) {
      const status = response?.status ?? "unknown";
      if (status === 403 || status === 429) {
        throw new Error(
          `GitHub rate limit (${status}) while fetching PRs for ${username} — not marking scan complete`
        );
      }
      console.warn(
        `[WARNING] GitHub REST search failed for ${username} page ${page}: ${status}`
      );
      break;
    }

    const payload = (await response.json()) as RestSearchResponse;
    if (totalCount === null) {
      totalCount = payload.total_count;
    }

    if (!payload.items?.length) {
      break;
    }

    for (const issue of payload.items) {
      const pr = restIssueToPullRequest(issue, username);
      if (pr) pullRequests.push(pr);
    }

    const fetchedAll =
      payload.items.length < 100 ||
      page * 100 >= (totalCount ?? 0) ||
      pullRequests.length >= (totalCount ?? 0);

    if (fetchedAll) {
      break;
    }

    await waitForSearchSlot(token);
  }

  if (
    totalCount !== null &&
    totalCount > pullRequests.length &&
    pullRequests.length > 0 &&
    pullRequests.length % 100 === 0
  ) {
    throw new Error(
      `Incomplete PR fetch for ${username} (${pullRequests.length}/${totalCount}) — rate limited`
    );
  }

  return pullRequests;
}

async function fetchMergedPullRequestsGraphql({
  token,
  username,
  year = 2026,
  maxPages = 10
}: FetchPullRequestsOptions): Promise<GithubPullRequest[]> {
  const query = `is:pr author:${username} merged:${year}-01-01..${year}-12-31`;
  const pullRequests: GithubPullRequest[] = [];
  let cursor: string | null = null;
  let page = 0;

  const MAX_RETRIES = 5;

  try {
    while (page < maxPages) {
      let response: Response | null = null;

      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        await waitForGraphqlSlot(token);

        response = await fetch(GITHUB_GRAPHQL_URL, {
          method: "POST",
          headers: {
            ...githubAuthHeaders(token),
            "content-type": "application/json"
          },
          body: JSON.stringify({
            query: SEARCH_QUERY,
            variables: {
              query,
              cursor
            }
          })
        });

        applyRateLimitHeaders(response);

        if (response.ok) {
          break;
        }

        const retryable =
          response.status === 403 ||
          response.status === 429 ||
          response.status === 502 ||
          response.status === 503;

        if (retryable && attempt < MAX_RETRIES - 1) {
          const waitMs = retryAfterMs(response, attempt);
          console.warn(
            `[WARNING] GitHub GraphQL HTTP ${response.status} for ${username}, waiting ${Math.round(waitMs / 1000)}s (retry ${attempt + 1}/${MAX_RETRIES})`
          );
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        break;
      }

      if (!response?.ok) {
        console.warn(
          `[WARNING] GitHub GraphQL request failed for ${username}: ${response?.status}, returning partial/empty`
        );
        return pullRequests;
      }

      const payload = (await response.json()) as SearchResponse;

      if (payload.errors?.length) {
        const rateLimited = payload.errors.some(
          (err) =>
            err.message?.toLowerCase().includes("rate limit") ||
            (err as { type?: string }).type === "RATE_LIMITED"
        );
        if (rateLimited) {
          throw new Error(
            `GitHub GraphQL rate limit while fetching PRs for ${username} — not marking scan complete`
          );
        }
        console.warn(`[WARNING] GitHub GraphQL errors for ${username}:`, payload.errors);
        return pullRequests;
      }

      const search = payload.data?.search;
      if (!search) {
        console.warn(`[WARNING] GitHub GraphQL response missing search for ${username}, returning empty array`);
        return pullRequests;
      }

      for (const node of search.nodes) {
        if (!node || node.state !== "MERGED" || !node.mergedAt) continue;
        pullRequests.push(toPullRequest(node));
      }

      page += 1;
      if (!search.pageInfo.hasNextPage || !search.pageInfo.endCursor) break;
      cursor = search.pageInfo.endCursor;
    }
  } catch (error) {
    console.warn(`[WARNING] Failed to fetch PRs for ${username}, returning empty array:`, error);
    return pullRequests;
  }

  return pullRequests;
}

export async function fetchMergedPullRequests(
  options: FetchPullRequestsOptions
): Promise<GithubPullRequest[]> {
  // PAT: GraphQL has ~5000 points/hour; REST Search has ~30 req/min (separate bucket).
  // Prefer GraphQL for bulk indexing, fall back to REST Search when GraphQL fails.
  try {
    const graphql = await fetchMergedPullRequestsGraphql(options);
    if (graphql.length > 0) {
      return graphql;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("rate limit")) {
      throw error;
    }
    console.warn(`[WARNING] GraphQL fetch failed for ${options.username}, trying REST Search`);
  }

  return fetchMergedPullRequestsRest(options);
}
