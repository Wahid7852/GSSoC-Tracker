import type {
  ContributionType,
  Difficulty,
  ParsedLabels,
  Quality,
  ScoreBreakdown,
  ScorePenalty,
  ValidationFlag
} from "./types";

export const DIFFICULTY_VALUES: Record<Difficulty, number> = {
  beginner: 20,
  intermediate: 35,
  advanced: 55,
  critical: 80
};

export const QUALITY_MULTIPLIERS: Record<Quality, number> = {
  clean: 1.2,
  exceptional: 1.5
};

export const TYPE_BONUSES: Record<ContributionType, number> = {
  docs: 5,
  testing: 10,
  design: 10,
  refactor: 10,
  bug: 10,
  feature: 10,
  accessibility: 15,
  performance: 15,
  devops: 15,
  security: 20
};

const DIFFICULTY_ORDER: Difficulty[] = [
  "beginner",
  "intermediate",
  "advanced",
  "critical"
];

const QUALITY_ORDER: Quality[] = ["clean", "exceptional"];

function highestDifficulty(difficulties: Difficulty[]): Difficulty | null {
  return difficulties.reduce<Difficulty | null>((highest, current) => {
    if (!highest) return current;
    return DIFFICULTY_ORDER.indexOf(current) > DIFFICULTY_ORDER.indexOf(highest)
      ? current
      : highest;
  }, null);
}

function highestQuality(qualities: Quality[]): Quality | null {
  return qualities.reduce<Quality | null>((highest, current) => {
    if (!highest) return current;
    return QUALITY_ORDER.indexOf(current) > QUALITY_ORDER.indexOf(highest)
      ? current
      : highest;
  }, null);
}

export function getScoreBreakdown(parsedLabels: ParsedLabels): ScoreBreakdown {
  const difficulty = highestDifficulty(parsedLabels.difficulties);
  const quality = highestQuality(parsedLabels.qualities);
  const difficultyValue = difficulty ? DIFFICULTY_VALUES[difficulty] : 0;
  const qualityMultiplier = quality ? QUALITY_MULTIPLIERS[quality] : 1;
  const typeBonus = parsedLabels.types.reduce(
    (total, type) => total + TYPE_BONUSES[type],
    0
  );
  const base = Math.round(50 + difficultyValue * qualityMultiplier + typeBonus);

  return {
    base,
    difficultyValue,
    qualityMultiplier,
    typeBonus,
    formula: `50 + (${difficultyValue} x ${qualityMultiplier}) + ${typeBonus}`
  };
}

export function getPenalties(flags: ValidationFlag[]): ScorePenalty[] {
  const codes = new Set(flags.map((flag) => flag.code));
  const penalties: ScorePenalty[] = [];

  if (codes.has("invalid_pr")) {
    penalties.push({
      code: "invalid_pr",
      label: "Invalid contribution",
      multiplier: 0,
      message: "Invalid, spam, or AI-slop labels zero the score."
    });
    return penalties;
  }

  if (codes.has("missing_approval")) {
    penalties.push({
      code: "missing_approval",
      label: "Missing approval",
      multiplier: 0.5,
      message: "Scored metadata exists without gssoc:approved."
    });
  }

  if (codes.has("multiple_levels") || codes.has("multiple_quality")) {
    penalties.push({
      code: "conflicting_labels",
      label: "Conflicting labels",
      multiplier: 0.7,
      message: "Conflicting difficulty or quality labels reduce trust."
    });
  }

  if (codes.has("draft_pr")) {
    penalties.push({
      code: "draft_merged_pr",
      label: "Draft merged PR",
      multiplier: 0.8,
      message: "Merged draft PR receives a reduced score."
    });
  }

  return penalties;
}

export function applyPenalties(baseScore: number, penalties: ScorePenalty[]): number {
  if (penalties.some((penalty) => penalty.multiplier === 0)) {
    return 0;
  }

  const score = penalties.reduce(
    (current, penalty) => current * penalty.multiplier,
    baseScore
  );

  return Math.max(0, Math.round(score));
}
