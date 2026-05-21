#!/usr/bin/env tsx

import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(__dirname, "./apps/web/.env.local") });

import {
  fetchMergedPullRequests,
  fetchOfficialProjects,
  normalizeRepositoryKey,
  officialProjectSet,
  parseLabels
} from "@gssoc-tracker/core";

const username = process.argv[2] ?? "saurabhhhcodes";
const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;

if (!token) {
  console.error("Missing GITHUB_TOKEN");
  process.exit(1);
}

async function main() {
  console.log(`\n=== Debug scan: ${username} ===\n`);

  const [projects, allPrs] = await Promise.all([
    fetchOfficialProjects(),
    fetchMergedPullRequests({ token, username, year: 2026, maxPages: 10 })
  ]);

  const projectKeys = officialProjectSet(projects);
  console.log(`Official projects loaded: ${projects.length}`);
  console.log(`Merged PRs from GitHub (2026): ${allPrs.length}`);

  const countsAsGssoc = allPrs.filter((pr) => {
    const inCatalog = projectKeys.has(
      normalizeRepositoryKey(pr.repository.owner, pr.repository.name)
    );
    return inCatalog || parseLabels(pr.labels).approved;
  });

  const approved = countsAsGssoc.filter((pr) => parseLabels(pr.labels).approved);

  console.log(`PRs counted (catalog or gssoc:approved): ${countsAsGssoc.length}`);
  const withGssocLabel = allPrs.filter((pr) =>
    pr.labels.some((l) => l.toLowerCase().includes("gssoc"))
  );

  console.log(`With gssoc:approved (scored): ${approved.length}`);
  console.log(`All PRs with any gssoc* label: ${withGssocLabel.length}`);

  const { getScoreBreakdown, applyPenalties, getPenalties, validatePullRequest } =
    await import("@gssoc-tracker/core");
  let trackerTotal = 0;
  for (const pr of approved) {
    const parsed = parseLabels(pr.labels);
    const flags = validatePullRequest(pr, parsed);
    const breakdown = getScoreBreakdown(parsed);
    const penalties = getPenalties(flags);
    trackerTotal += applyPenalties(breakdown.base, penalties);
  }
  console.log(`Tracker score sum (approved PRs): ${trackerTotal}`);

  const labelCounts = new Map<string, number>();
  for (const pr of allPrs) {
    for (const label of pr.labels) {
      const key = label.trim().toLowerCase();
      labelCounts.set(key, (labelCounts.get(key) ?? 0) + 1);
    }
  }

  const unrecognized = [...labelCounts.entries()]
    .filter(([label]) => label.includes("gssoc") || label.startsWith("level:") || label.startsWith("type"))
    .filter(([label]) => {
      const parsed = parseLabels([label]);
      return parsed.scoring.length === 0 && label !== "gssoc:approved";
    })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);

  console.log("\nCommon gssoc/level/type labels we do NOT score:");
  for (const [label, count] of unrecognized) {
    console.log(`  ${count}x  ${label}`);
  }

}

main().catch(console.error);
