import type { ScoredPullRequest, ValidationFlag } from "@gssoc-tracker/core";
import { ExternalLink, GitPullRequestArrow, ShieldAlert, ShieldCheck } from "lucide-react";

import { ConfidencePill } from "@/components/confidence-pill";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatDate(date: string | null | undefined) {
  if (!date) return "Unknown";
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "2-digit"
  }).format(new Date(date));
}

function flagVariant(flag: ValidationFlag) {
  if (flag.severity === "danger") return "danger";
  if (flag.severity === "warning") return "warning";
  return "secondary";
}

export function PrCard({ pr }: { pr: ScoredPullRequest }) {
  return (
    <Card className="border-border/85 bg-card/85">
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <CardTitle className="break-words text-base leading-6">
              <a href={pr.url} target="_blank" rel="noreferrer" className="hover:text-primary">
                {pr.title}
              </a>
            </CardTitle>
            <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <GitPullRequestArrow className="h-3.5 w-3.5" aria-hidden="true" />
                {pr.repository.nameWithOwner}#{pr.number}
              </span>
              <span>{formatDate(pr.mergedAt)}</span>
              <span>
                +{pr.additions} -{pr.deletions}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ConfidencePill confidence={pr.confidence} />
            <a
              href={pr.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              aria-label="Open pull request"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background/50 p-3">
            <p className="text-xs uppercase text-muted-foreground">Score</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-primary">
              {pr.finalScore}
            </p>
          </div>
          <div className="rounded-md border border-border bg-background/50 p-3">
            <p className="text-xs uppercase text-muted-foreground">Base</p>
            <p className="mt-1 font-mono text-lg text-foreground">{pr.baseScore}</p>
            <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
              {pr.scoreBreakdown.formula}
            </p>
          </div>
          <div className="rounded-md border border-border bg-background/50 p-3">
            <p className="text-xs uppercase text-muted-foreground">Penalty</p>
            <p className="mt-1 font-mono text-lg text-foreground">
              {pr.penalties.length === 0 ? "none" : `${pr.penalties.length} applied`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {pr.labels.length === 0 ? (
            <Badge variant="outline">no labels</Badge>
          ) : (
            pr.labels.map((label) => (
              <Badge key={label} variant="outline" className="font-mono">
                {label}
              </Badge>
            ))
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            {pr.flags.length === 0 ? (
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-300" aria-hidden="true" />
            )}
            Integrity
          </div>
          <div className="flex flex-wrap gap-2">
            {pr.flags.length === 0 ? (
              <Badge variant="default">metadata consistent</Badge>
            ) : (
              pr.flags.map((flag) => (
                <Badge key={flag.code} variant={flagVariant(flag)} title={flag.message}>
                  {flag.code}
                </Badge>
              ))
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
