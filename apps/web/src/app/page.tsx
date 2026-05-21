import Link from "next/link";
import { Activity, DatabaseZap, Github, ScanSearch, ShieldCheck } from "lucide-react";

import { LeaderboardPreview } from "@/components/leaderboard-preview";
import { SearchForm } from "@/components/search-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getTopLeaderboardEntries } from "@/lib/server/analyzer";

export const revalidate = 300;

export default async function HomePage() {
  const entries = await getTopLeaderboardEntries(10);

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-10 sm:px-6 lg:px-8">
      <section className="grid min-h-[calc(100vh-9rem)] items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="max-w-3xl">
          <div className="mb-5 flex flex-wrap gap-2">
            <Badge variant="default" className="font-mono">
              GSSoC 2026
            </Badge>
            <Badge variant="outline" className="font-mono">
              GraphQL PR intelligence
            </Badge>
          </div>
          <h1 className="max-w-3xl text-5xl font-semibold tracking-normal text-foreground sm:text-6xl">
            GSSoC Tracker
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
            Leaderboard and PR scanner that actually validates contributions.
          </p>
          <div className="mt-8 max-w-2xl">
            <SearchForm />
          </div>
          <div className="mt-6 flex flex-wrap gap-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Approval-aware
            </span>
            <span className="inline-flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              Penalty engine
            </span>
            <span className="inline-flex items-center gap-2">
              <DatabaseZap className="h-4 w-4 text-primary" aria-hidden="true" />
              15-minute cache
            </span>
          </div>
        </div>

        <div className="grid gap-4">
          <Card className="scanline overflow-hidden border-primary/20 bg-card/75">
            <CardContent className="p-0">
              <div className="border-b border-border bg-background/70 px-4 py-3 font-mono text-xs text-muted-foreground">
                integrity-scan://gssoc-2026
              </div>
              <div className="space-y-3 p-5 font-mono text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">label trust</span>
                  <span className="text-primary">verified with penalties</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full w-4/5 rounded-full bg-primary shadow-glow" />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-border bg-background/55 p-3">
                    <ScanSearch className="mb-2 h-4 w-4 text-primary" aria-hidden="true" />
                    <p className="text-muted-foreground">merged PRs</p>
                  </div>
                  <div className="rounded-md border border-border bg-background/55 p-3">
                    <Github className="mb-2 h-4 w-4 text-primary" aria-hidden="true" />
                    <p className="text-muted-foreground">official repos</p>
                  </div>
                  <div className="rounded-md border border-border bg-background/55 p-3">
                    <ShieldCheck className="mb-2 h-4 w-4 text-primary" aria-hidden="true" />
                    <p className="text-muted-foreground">confidence</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          <LeaderboardPreview entries={entries} />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Link
          href="/api/projects/refresh"
          className="rounded-lg border border-border bg-card/60 p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
        >
          <p className="font-mono text-sm uppercase text-primary">Project Source</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Official repositories are extracted from the GirlScript project page.
          </p>
        </Link>
        <Link
          href="/leaderboard"
          className="rounded-lg border border-border bg-card/60 p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
        >
          <p className="font-mono text-sm uppercase text-primary">Leaderboard</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Cached scans are ranked by validated score and confidence.
          </p>
        </Link>
        <a
          href="https://docs.github.com/en/graphql"
          className="rounded-lg border border-border bg-card/60 p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
        >
          <p className="font-mono text-sm uppercase text-primary">GitHub GraphQL</p>
          <p className="mt-2 text-sm text-muted-foreground">
            PR metadata comes from authenticated GitHub GraphQL search.
          </p>
        </a>
      </section>
    </main>
  );
}
