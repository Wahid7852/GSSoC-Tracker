#!/usr/bin/env tsx

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { fetchGssocLeaderboard } from "@gssoc-tracker/core";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const OUTPUT_PATH = join(__dirname, "gssoc-leaderboard.json");

async function main() {
  console.log("Fetching GSSoC leaderboard from API...");
  const startedAt = Date.now();

  const { entries, allEntries, usernames } = await fetchGssocLeaderboard();

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`Done in ${elapsed}s`);
  console.log(`Total (API): ${entries.total}`);
  console.log(`Pages (API): ${entries.pages}`);
  console.log(`Fetched entries: ${allEntries.length}`);
  console.log(`Unique GitHub usernames: ${usernames.length}`);

  if (usernames.length > 0) {
    const sample = usernames.slice(0, 5).join(", ");
    console.log(`Sample usernames: ${sample}${usernames.length > 5 ? "..." : ""}`);
  }

  await writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        total: entries.total,
        pages: entries.pages,
        entryCount: allEntries.length,
        usernameCount: usernames.length,
        entries: allEntries
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Saved summary to ${OUTPUT_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
