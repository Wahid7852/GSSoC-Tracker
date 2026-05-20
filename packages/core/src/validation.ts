import type {
  Confidence,
  GithubPullRequest,
  ParsedLabels,
  ValidationFlag
} from "./types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isRecent(date: string, now = new Date()): boolean {
  const created = new Date(date);
  if (Number.isNaN(created.getTime())) return false;
  return now.getTime() - created.getTime() <= 45 * MS_PER_DAY;
}

function hasMaintainerSignal(pr: GithubPullRequest): boolean {
  const author = pr.authorLogin.toLowerCase();
  const repoOwner = pr.repository.owner.toLowerCase();
  const mergedBy = pr.mergedByLogin?.toLowerCase();

  if (mergedBy && mergedBy !== author) return true;
  if (repoOwner !== author) return true;

  return pr.reviewAuthorLogins.some(
    (login) => login.toLowerCase() !== author && login.toLowerCase() !== repoOwner
  );
}

export function validatePullRequest(
  pr: GithubPullRequest,
  parsedLabels: ParsedLabels
): ValidationFlag[] {
  const flags: ValidationFlag[] = [];
  const hasScoringLabels = parsedLabels.scoring.length > 0;
  const totalChangeSize = pr.additions + pr.deletions;
  const repoOwnerIsAuthor =
    pr.repository.owner.toLowerCase() === pr.authorLogin.toLowerCase();

  if (hasScoringLabels && !parsedLabels.approved) {
    flags.push({
      code: "missing_approval",
      severity: "warning",
      message: "PR has scoring labels but lacks gssoc:approved."
    });
  }

  if (parsedLabels.difficulties.length > 1) {
    flags.push({
      code: "multiple_levels",
      severity: "warning",
      message: "Multiple difficulty labels are present."
    });
  }

  if (parsedLabels.qualities.length > 1) {
    flags.push({
      code: "multiple_quality",
      severity: "warning",
      message: "Conflicting quality labels are present."
    });
  }

  if (pr.isDraft) {
    flags.push({
      code: "draft_pr",
      severity: "warning",
      message: "Merged PR is still marked as draft."
    });
  }

  if (pr.state === "CLOSED" && !pr.mergedAt && hasScoringLabels) {
    flags.push({
      code: "closed_unmerged_scored",
      severity: "danger",
      message: "Closed unmerged PR has scoring labels."
    });
  }

  if (parsedLabels.invalid.length > 0) {
    flags.push({
      code: "invalid_pr",
      severity: "danger",
      message: `Invalid contribution marker found: ${parsedLabels.invalid.join(", ")}.`
    });
  }

  if (repoOwnerIsAuthor) {
    flags.push({
      code: "self_owned_repo",
      severity: "warning",
      message: "Contributor owns the repository."
    });
  }

  if (isRecent(pr.repository.createdAt)) {
    flags.push({
      code: "recent_repo",
      severity: "info",
      message: "Repository was created recently."
    });
  }

  if (pr.repository.stargazerCount <= 2) {
    flags.push({
      code: "low_star_repo",
      severity: "info",
      message: "Repository has very low public traction."
    });
  }

  if (!hasMaintainerSignal(pr)) {
    flags.push({
      code: "no_real_maintainers",
      severity: "warning",
      message: "No clear maintainer signal was found in merge/review metadata."
    });
  }

  if (
    parsedLabels.difficulties.includes("critical") &&
    pr.changedFiles <= 1 &&
    totalChangeSize <= 10
  ) {
    flags.push({
      code: "tiny_critical_pr",
      severity: "danger",
      message: "Tiny PR carries a critical difficulty label."
    });
  }

  const hasInflatedLabel =
    parsedLabels.difficulties.includes("advanced") ||
    parsedLabels.difficulties.includes("critical") ||
    parsedLabels.qualities.includes("exceptional") ||
    parsedLabels.types.includes("security") ||
    parsedLabels.types.includes("performance");

  if (hasInflatedLabel && totalChangeSize <= 5) {
    flags.push({
      code: "inflated_small_pr",
      severity: "danger",
      message: "Very small change has high-value labels."
    });
  }

  if (
    repoOwnerIsAuthor &&
    pr.repository.stargazerCount <= 2 &&
    isRecent(pr.repository.createdAt)
  ) {
    flags.push({
      code: "suspicious_activity_pattern",
      severity: "danger",
      message: "Repo ownership, age, and activity signals look suspicious together."
    });
  }

  return flags;
}

export function getConfidence(
  flags: ValidationFlag[],
  parsedLabels: ParsedLabels
): { confidence: Confidence; reasons: string[] } {
  const dangerCount = flags.filter((flag) => flag.severity === "danger").length;
  const warningCount = flags.filter((flag) => flag.severity === "warning").length;
  const codes = new Set(flags.map((flag) => flag.code));
  const reasons = flags.map((flag) => flag.message);

  if (
    codes.has("invalid_pr") ||
    codes.has("tiny_critical_pr") ||
    codes.has("inflated_small_pr") ||
    codes.has("suspicious_activity_pattern") ||
    dangerCount >= 2
  ) {
    return { confidence: "SUSPICIOUS", reasons };
  }

  if (
    codes.has("missing_approval") ||
    codes.has("multiple_levels") ||
    codes.has("multiple_quality") ||
    codes.has("self_owned_repo") ||
    warningCount >= 2
  ) {
    return { confidence: "LOW", reasons };
  }

  if (warningCount === 1 || parsedLabels.scoring.length === 0) {
    return {
      confidence: "MEDIUM",
      reasons: reasons.length > 0 ? reasons : ["No recognized scoring labels were found."]
    };
  }

  return { confidence: "HIGH", reasons: ["Approved labels and metadata look consistent."] };
}
