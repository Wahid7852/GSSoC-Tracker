import Link from "next/link";
import { Search, Trophy, ChevronLeft, ChevronRight } from "lucide-react";

import { ConfidencePill } from "@/components/confidence-pill";
import { SearchForm } from "@/components/search-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { ConfidenceReasons } from "@/components/confidence-pill";
import { getLeaderboard } from "@/lib/server/analyzer";
import { Button } from "@/components/ui/button";

export const revalidate = 300;

export default async function LeaderboardPage({
  searchParams
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  const currentPage = Math.max(1, parseInt(pageParam || "1"));
  const data = await getLeaderboard(currentPage, 100);

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <section className="flex flex-col gap-6 rounded-lg border border-primary/20 bg-card/65 p-5 shadow-panel backdrop-blur lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1">
          <p className="font-mono text-sm uppercase text-primary">Public leaderboard</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-normal">Validated Scores</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Score column uses official GSSoC points. PRs, flags, and confidence are filled by
            the automated GitHub scan (hourly on Vercel, or run locally with{" "}
            <code className="font-mono text-xs">pnpm scan:contributors</code>).
          </p>
        </div>
        <div className="w-full max-w-md">
          <SearchForm compact />
        </div>
      </section>

      <Card className="border-border/85 bg-card/80">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-mono text-base uppercase">
            <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
            Rankings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {data.entries.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-background/50 p-8 text-center">
              <Search className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
              <p className="text-muted-foreground">
                Run a contributor scan to seed the leaderboard cache.
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Username</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead className="text-right">PRs</TableHead>
                    <TableHead className="text-right">Flags</TableHead>
                    <TableHead>Confidence</TableHead>
                    <TableHead className="min-w-[12rem]">Why</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.entries.map((entry) => (
                    <TableRow key={entry.username}>
                      <TableCell className="font-mono text-primary">#{entry.rank}</TableCell>
                      <TableCell>
                        <Link
                          href={`/user/${entry.username}`}
                          className="font-medium text-foreground hover:text-primary"
                        >
                          {entry.username}
                        </Link>
                        {entry.trackerScore != null && entry.trackerScore !== entry.score ? (
                          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                            Tracker: {entry.trackerScore}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right font-mono">{entry.score}</TableCell>
                      <TableCell className="text-right font-mono">{entry.prCount}</TableCell>
                      <TableCell className="text-right font-mono">
                        {entry.flaggedPrCount}
                      </TableCell>
                      <TableCell>
                        <ConfidencePill
                          confidence={entry.confidence}
                          reasons={entry.confidenceReasons}
                        />
                      </TableCell>
                      <TableCell>
                        <ConfidenceReasons reasons={entry.confidenceReasons ?? []} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                  Page {currentPage} of {data.totalPages} ({data.totalEntries} total)
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                  >
                    <Link
                      href={{
                        pathname: "/leaderboard",
                        query: { page: currentPage - 1 }
                      }}
                      aria-disabled={currentPage <= 1}
                    >
                      <ChevronLeft className="h-4 w-4 mr-1" aria-hidden="true" />
                      Previous
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= data.totalPages}
                  >
                    <Link
                      href={{
                        pathname: "/leaderboard",
                        query: { page: currentPage + 1 }
                      }}
                      aria-disabled={currentPage >= data.totalPages}
                    >
                      Next
                      <ChevronRight className="h-4 w-4 ml-1" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
