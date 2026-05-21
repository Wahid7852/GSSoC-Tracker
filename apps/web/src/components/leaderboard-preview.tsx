import Link from "next/link";
import type { LeaderboardEntry } from "@gssoc-tracker/core";
import { ArrowUpRight } from "lucide-react";

import { ConfidencePill } from "@/components/confidence-pill";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";

export function LeaderboardPreview({ entries }: { entries: LeaderboardEntry[] }) {
  return (
    <Card className="overflow-hidden border-primary/20 bg-card/75 backdrop-blur">
      <CardHeader className="flex-row items-center justify-between gap-4">
        <CardTitle className="font-mono text-base uppercase">Leaderboard Signal</CardTitle>
        <Link
          href="/leaderboard"
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          Open
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background/50 p-5 font-mono text-sm text-muted-foreground">
            No scans cached yet.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>User</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead className="hidden sm:table-cell">Confidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.slice(0, 5).map((entry) => (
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
                  <TableCell className="hidden sm:table-cell">
                    <ConfidencePill
                      confidence={entry.confidence}
                      reasons={entry.confidenceReasons}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
