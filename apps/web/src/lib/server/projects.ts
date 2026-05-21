// import "server-only";

import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  fetchOfficialProjects as fetchOfficialProjectsFromSource,
  type OfficialProject
} from "@gssoc-tracker/core";

import { isFresh, setCache, getTrackerCache } from "./cache";

const PROJECT_CACHE_FILE = join(tmpdir(), "gssoc-tracker-projects-cache.json");

async function readProjectCacheFile(): Promise<OfficialProject[] | null> {
  try {
    const content = await readFile(PROJECT_CACHE_FILE, "utf8");
    const payload = JSON.parse(content) as {
      expiresAt?: number;
      projects?: OfficialProject[];
    };

    if (
      payload.expiresAt &&
      payload.expiresAt > Date.now() &&
      Array.isArray(payload.projects)
    ) {
      return payload.projects;
    }
  } catch {
    return null;
  }

  return null;
}

async function writeProjectCacheFile(projects: OfficialProject[]): Promise<void> {
  const payload = {
    expiresAt: Date.now() + 15 * 60 * 1000,
    projects
  };

  try {
    await writeFile(PROJECT_CACHE_FILE, JSON.stringify(payload, null, 2), "utf8");
  } catch {
    const dir = await mkdtemp(join(tmpdir(), "gssoc-tracker-"));
    await writeFile(join(dir, "projects-cache.json"), JSON.stringify(payload, null, 2), "utf8");
  }
}

export async function getOfficialProjects(): Promise<OfficialProject[]> {
  const cache = await getTrackerCache();
  if (isFresh(cache.projects)) {
    return cache.projects.value;
  }

  const persisted = await readProjectCacheFile();
  if (persisted) {
    cache.projects = setCache(persisted);
    return persisted;
  }

  return refreshOfficialProjects();
}

export async function refreshOfficialProjects(): Promise<OfficialProject[]> {
  const projects = await fetchOfficialProjectsFromSource();
  const cache = await getTrackerCache();
  cache.projects = setCache(projects);
  await writeProjectCacheFile(projects);
  return projects;
}
