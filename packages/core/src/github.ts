import type { GithubPullRequest, OfficialProject } from "./types";

const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";
const GSSOC_PROJECTS_URL = "https://gssoc.girlscript.org/projects";
const GSSOC_PROJECTS_API_URL = "https://gssoc.girlscript.org/api/projects";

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

export async function fetchMergedPullRequests({
  token,
  username,
  year = 2026,
  maxPages = 5
}: FetchPullRequestsOptions): Promise<GithubPullRequest[]> {
  const query = `is:pr author:${username} merged:${year}-01-01..${year}-12-31`;
  const pullRequests: GithubPullRequest[] = [];
  let cursor: string | null = null;
  let page = 0;

  while (page < maxPages) {
    const response = await fetch(GITHUB_GRAPHQL_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "user-agent": "gssoc-tracker/0.1"
      },
      body: JSON.stringify({
        query: SEARCH_QUERY,
        variables: {
          query,
          cursor
        }
      })
    });

    if (!response.ok) {
      throw new Error(`GitHub GraphQL request failed: ${response.status}`);
    }

    const payload = (await response.json()) as SearchResponse;

    if (payload.errors?.length) {
      throw new Error(payload.errors.map((error) => error.message).join("; "));
    }

    const search = payload.data?.search;
    if (!search) {
      throw new Error("GitHub GraphQL response did not include search results.");
    }

    for (const node of search.nodes) {
      if (!node || node.state !== "MERGED" || !node.mergedAt) continue;
      pullRequests.push(toPullRequest(node));
    }

    page += 1;
    if (!search.pageInfo.hasNextPage || !search.pageInfo.endCursor) break;
    cursor = search.pageInfo.endCursor;
  }

  return pullRequests;
}
