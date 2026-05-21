import type {
  ContributionType,
  Difficulty,
  InvalidLabel,
  ParsedLabels,
  Quality
} from "./types";

export const APPROVAL_LABEL = "gssoc:approved";

export const INVALID_LABELS: Record<string, InvalidLabel> = {
  "gssoc:invalid": "invalid",
  "gssoc:spam": "spam",
  "gssoc:ai-slop": "ai-slop"
};

export const DIFFICULTY_LABELS: Record<string, Difficulty> = {
  "level:beginner": "beginner",
  "level:intermediate": "intermediate",
  "level:advanced": "advanced",
  "level:critical": "critical",
  // Aliases used on GSSoC repos
  "level:medium": "intermediate",
  "level:hard": "advanced",
  "gssoc-level1": "beginner",
  "gssoc-level2": "intermediate",
  "gssoc-level3": "advanced",
  "gssoc:level-1": "beginner",
  "gssoc:level-2": "intermediate",
  "gssoc:level-3": "advanced"
};

export const QUALITY_LABELS: Record<string, Quality> = {
  "quality:clean": "clean",
  "quality:exceptional": "exceptional"
};

export const TYPE_LABELS: Record<string, ContributionType> = {
  "type:docs": "docs",
  "type:testing": "testing",
  "type:design": "design",
  "type:refactor": "refactor",
  "type:bug": "bug",
  "type:feature": "feature",
  "type:accessibility": "accessibility",
  "type:performance": "performance",
  "type:devops": "devops",
  "type:security": "security",
  // Common typos / plural prefixes on GSSoC PRs
  "type:assessibility": "accessibility",
  "types:docs": "docs",
  "types:testing": "testing",
  "types:design": "design",
  "types:refactor": "refactor",
  "types:bug": "bug",
  "types:feature": "feature",
  "types:accessibility": "accessibility",
  "types:performance": "performance",
  "types:devops": "devops",
  "types:security": "security"
};

export function normalizeLabel(label: string): string {
  return label.trim().toLowerCase();
}

/** Expand messy GSSoC label strings into tokens the scorer understands. */
export function expandScoringLabels(labels: string[]): string[] {
  const expanded = new Set<string>();

  for (const label of labels.map(normalizeLabel).filter(Boolean)) {
    expanded.add(label);

    if (label.startsWith("types:")) {
      expanded.add(label.replace(/^types:/, "type:"));
    }

    for (const match of label.matchAll(/type:[a-z]+/g)) {
      expanded.add(match[0]);
    }
    for (const match of label.matchAll(/level:[a-z]+/g)) {
      expanded.add(match[0]);
    }
  }

  return [...expanded];
}

export function parseLabels(labels: string[]): ParsedLabels {
  const raw = expandScoringLabels(labels);
  const recognized = new Set<string>();
  const scoring = new Set<string>();
  const invalid = new Set<InvalidLabel>();
  const difficulties = new Set<Difficulty>();
  const qualities = new Set<Quality>();
  const types = new Set<ContributionType>();

  let approved = false;

  for (const label of raw) {
    if (label === APPROVAL_LABEL) {
      approved = true;
      recognized.add(label);
      continue;
    }

    const invalidValue = INVALID_LABELS[label];
    if (invalidValue) {
      invalid.add(invalidValue);
      recognized.add(label);
      scoring.add(label);
      continue;
    }

    const difficulty = DIFFICULTY_LABELS[label];
    if (difficulty) {
      difficulties.add(difficulty);
      recognized.add(label);
      scoring.add(label);
      continue;
    }

    const quality = QUALITY_LABELS[label];
    if (quality) {
      qualities.add(quality);
      recognized.add(label);
      scoring.add(label);
      continue;
    }

    const type = TYPE_LABELS[label];
    if (type) {
      types.add(type);
      recognized.add(label);
      scoring.add(label);
    }
  }

  return {
    approved,
    invalid: [...invalid],
    difficulties: [...difficulties],
    qualities: [...qualities],
    types: [...types],
    raw,
    recognized: [...recognized],
    scoring: [...scoring]
  };
}
