import Link from "next/link";
import { Search, Trophy } from "lucide-react";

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
import { getLeaderboard } from "@/lib/server/analyzer";

export const dynamic = "force-dynamic";

export default function LeaderboardPage() {
  const entries = getLeaderboard();

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <section className="flex flex-col gap-6 rounded-lg border border-primary/20 bg-card/65 p-5 shadow-panel backdrop-blur lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="font-mono text-sm uppercase text-primary">Public leaderboard</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-normal">Validated Scores</h1>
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
        <CardContent>
          {entries.length === 0 ? (
            <div className="rounded-md border border-dashed border-border bg-background/50 p-8 text-center">
              <Search className="mx-auto mb-3 h-8 w-8 text-primary" aria-hidden="true" />
              <p className="text-muted-foreground">
                Run a contributor scan to seed the leaderboard cache.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Username</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">PRs</TableHead>
                  <TableHead className="text-right">Flags</TableHead>
                  <TableHead>Confidence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry.username}>
                    <TableCell className="font-mono text-primary">#{entry.rank}</TableCell>
                    <TableCell>
                      <Link
                        href={`/user/${entry.username}`}
                        className="font-medium text-foreground hover:text-primary"
                      >
                        {entry.username}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-mono">{entry.score}</TableCell>
                    <TableCell className="text-right font-mono">{entry.prCount}</TableCell>
                    <TableCell className="text-right font-mono">
                      {entry.flaggedPrCount}
                    </TableCell>
                    <TableCell>
                      <ConfidencePill confidence={entry.confidence} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
