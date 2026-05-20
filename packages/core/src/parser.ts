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
  "level:critical": "critical"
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
  "type:security": "security"
};

export function normalizeLabel(label: string): string {
  return label.trim().toLowerCase();
}

export function parseLabels(labels: string[]): ParsedLabels {
  const raw = labels.map(normalizeLabel).filter(Boolean);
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
