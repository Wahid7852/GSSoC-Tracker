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
  className
}: {
  confidence: Confidence;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-mono", tone[confidence], className)}>
      {confidence}
    </Badge>
  );
}
