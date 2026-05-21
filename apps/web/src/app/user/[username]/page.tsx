import Link from "next/link";
import {
  BadgeAlert,
  GitPullRequestArrow,
  Medal,
  Shield,
  Sigma,
  Trophy
} from "lucide-react";

import { ConfidencePill, ConfidenceReasons } from "@/components/confidence-pill";
import { PrCard } from "@/components/pr-card";
import { SearchForm } from "@/components/search-form";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getUserAnalysis } from "@/lib/server/analyzer";

export const revalidate = 300;

export default async function UserPage({
  params
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;

  try {
    const analysis = await getUserAnalysis(decodeURIComponent(username));

    return (
      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <section className="flex flex-col gap-6 rounded-lg border border-primary/20 bg-card/65 p-5 shadow-panel backdrop-blur lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-sm uppercase text-primary">Contributor</p>
              <ConfidencePill
                confidence={analysis.confidence}
                reasons={analysis.confidenceReasons}
              />
            </div>
            <h1 className="mt-2 break-words text-4xl font-semibold tracking-normal">
              {analysis.username}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {analysis.officialProjectsChecked} official repositories checked ·{" "}
              {analysis.skippedPrCount} merged PRs skipped outside the project set
            </p>
          </div>
          <div className="w-full max-w-md">
            <SearchForm compact />
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Total score" value={analysis.totalScore} icon={Sigma} />
          <StatCard label="Rank" value={analysis.rank ? `#${analysis.rank}` : "N/A"} icon={Trophy} />
          <StatCard
            label="Merged PRs"
            value={analysis.officialMergedPrCount}
            icon={GitPullRequestArrow}
          />
          <StatCard label="Flags" value={analysis.flaggedPrCount} icon={BadgeAlert} />
          <StatCard label="Confidence" value={analysis.confidence} icon={Shield} />
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-mono text-lg uppercase text-foreground">Pull Requests</h2>
              <Button asChild variant="outline" size="sm">
                <Link href="/leaderboard">
                  <Medal className="mr-2 h-4 w-4" aria-hidden="true" />
                  Leaderboard
                </Link>
              </Button>
            </div>
            {analysis.prs.length === 0 ? (
              <Card className="border-dashed bg-card/70">
                <CardContent className="p-8 text-center text-muted-foreground">
                  No merged 2026 PRs matched the official GSSoC project list.
                </CardContent>
              </Card>
            ) : (
              analysis.prs.map((pr) => <PrCard key={pr.id} pr={pr} />)
            )}
          </div>

          <aside className="space-y-4">
            <Card className="border-primary/20 bg-card/75">
              <CardHeader>
                <CardTitle className="font-mono text-base uppercase">Score Rules</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 font-mono text-xs text-muted-foreground">
                <p>base = 50 + level x quality + type bonuses</p>
                <p>missing approval: -50%</p>
                <p>conflicts: -30%</p>
                <p>draft merged PR: -20%</p>
                <p>invalid/spam/ai-slop: 0</p>
              </CardContent>
            </Card>
            <Card className="border-border bg-card/75">
              <CardHeader>
                <CardTitle className="font-mono text-base uppercase">Confidence</CardTitle>
              </CardHeader>
              <CardContent>
                <ConfidenceReasons reasons={analysis.confidenceReasons} />
              </CardContent>
            </Card>
            <Card className="border-border bg-card/75">
              <CardHeader>
                <CardTitle className="font-mono text-base uppercase">Scan Stamp</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 font-mono text-xs text-muted-foreground">
                <p>{new Date(analysis.generatedAt).toLocaleString()}</p>
                <p>{analysis.mergedPrCount} merged PRs from GitHub search</p>
                <p>{analysis.officialMergedPrCount} official PRs scored</p>
              </CardContent>
            </Card>
          </aside>
        </section>
      </main>
    );
  } catch (error) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl items-center px-4 py-10 sm:px-6 lg:px-8">
        <Card className="w-full border-red-400/25 bg-card/80">
          <CardHeader>
            <CardTitle className="font-mono uppercase text-red-200">Scan failed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-muted-foreground">
              {error instanceof Error ? error.message : "The scanner could not complete."}
            </p>
            <SearchForm />
          </CardContent>
        </Card>
      </main>
    );
  }
}
