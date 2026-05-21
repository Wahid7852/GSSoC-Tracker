import type { Confidence } from "@gssoc-tracker/core";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const tone: Record<Confidence, string> = {
  HIGH: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200",
  MEDIUM: "border-sky-300/30 bg-sky-400/10 text-sky-200",
  LOW: "border-amber-300/30 bg-amber-400/10 text-amber-200",
  SUSPICIOUS: "border-red-300/30 bg-red-500/10 text-red-200"
};

export function ConfidencePill({
  confidence,
  reasons,
  className
}: {
  confidence: Confidence;
  reasons?: string[];
  className?: string;
}) {
  const title =
    reasons && reasons.length > 0 ? reasons.join(" · ") : undefined;

  return (
    <Badge
      variant="outline"
      title={title}
      className={cn("font-mono", tone[confidence], className)}
    >
      {confidence}
    </Badge>
  );
}

export function ConfidenceReasons({
  reasons,
  className
}: {
  reasons: string[];
  className?: string;
}) {
  if (reasons.length === 0) {
    return (
      <p className={cn("text-xs text-muted-foreground", className)}>
        No confidence notes yet.
      </p>
    );
  }

  return (
    <ul className={cn("list-disc space-y-1 pl-4 text-xs text-muted-foreground", className)}>
      {reasons.map((reason) => (
        <li key={reason}>{reason}</li>
      ))}
    </ul>
  );
}
