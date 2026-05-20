export type Difficulty = "beginner" | "intermediate" | "advanced" | "critical";

export type Quality = "clean" | "exceptional";

export type ContributionType =
  | "docs"
  | "testing"
  | "design"
  | "refactor"
  | "bug"
  | "feature"
  | "accessibility"
  | "performance"
  | "devops"
  | "security";

export type InvalidLabel = "invalid" | "spam" | "ai-slop";

export type Confidence = "HIGH" | "MEDIUM" | "LOW" | "SUSPICIOUS";

export type FlagSeverity = "info" | "warning" | "danger";

export type ValidationFlagCode =
  | "missing_approval"
  | "multiple_levels"
  | "multiple_quality"
  | "draft_pr"
  | "closed_unmerged_scored"
  | "invalid_pr"
  | "self_owned_repo"
  | "recent_repo"
  | "low_star_repo"
  | "no_real_maintainers"
  | "tiny_critical_pr"
  | "inflated_small_pr"
  | "suspicious_activity_pattern";

export type PenaltyCode =
  | "missing_approval"
  | "conflicting_labels"
  | "draft_merged_pr"
  | "invalid_pr";

export interface OfficialProject {
  owner: string;
  name: string;
  url: string;
  source: "gssoc-projects-page";
}

export interface GithubRepository {
  owner: string;
  name: string;
  nameWithOwner: string;
  url: string;
  createdAt: string;
  stargazerCount: number;
  isFork: boolean;
  primaryLanguage?: {
    name: string;
    color?: string | null;
  } | null;
}

export interface GithubPullRequest {
  id: string;
  number: number;
  title: string;
  url: string;
  state: "OPEN" | "CLOSED" | "MERGED";
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  mergedAt?: string | null;
  additions: number;
  deletions: number;
  changedFiles: number;
  authorLogin: string;
  mergedByLogin?: string | null;
  reviewAuthorLogins: string[];
  labels: string[];
  repository: GithubRepository;
}

export interface ParsedLabels {
  approved: boolean;
  invalid: InvalidLabel[];
  difficulties: Difficulty[];
  qualities: Quality[];
  types: ContributionType[];
  raw: string[];
  recognized: string[];
  scoring: string[];
}

export interface ValidationFlag {
  code: ValidationFlagCode;
  severity: FlagSeverity;
  message: string;
}

export interface ScoreBreakdown {
  base: number;
  difficultyValue: number;
  qualityMultiplier: number;
  typeBonus: number;
  formula: string;
}

export interface ScorePenalty {
  code: PenaltyCode;
  label: string;
  multiplier: number;
  message: string;
}

export interface ScoredPullRequest extends GithubPullRequest {
  parsedLabels: ParsedLabels;
  baseScore: number;
  finalScore: number;
  scoreBreakdown: ScoreBreakdown;
  penalties: ScorePenalty[];
  flags: ValidationFlag[];
  confidence: Confidence;
  confidenceReasons: string[];
}

export interface UserAnalysis {
  username: string;
  totalScore: number;
  rank: number | null;
  confidence: Confidence;
  mergedPrCount: number;
  officialMergedPrCount: number;
  skippedPrCount: number;
  flaggedPrCount: number;
  officialProjectsChecked: number;
  generatedAt: string;
  prs: ScoredPullRequest[];
}

export interface LeaderboardEntry {
  username: string;
  score: number;
  rank: number;
  prCount: number;
  flaggedPrCount: number;
  confidence: Confidence;
  updatedAt: string;
}
