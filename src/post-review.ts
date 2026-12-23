/**
 * v0.3.3 — PR Review deduplication (TASKS row 102).
 *
 * Replaces the prior "Post PR comment" workflow that created a new issue
 * comment per pipeline run. On every push to the PR (i.e. every new commit),
 * the AI re-runs and would otherwise post N separate review comments —
 * accumulating noise in the PR timeline.
 *
 * Strategy: a single PR Review per pull request, edited on subsequent runs
 * by anchor in the review body. We embed a hidden HTML comment marker
 * `<!-- ai-review-session:{commit_sha} -->` plus a JSON-encoded snapshot of
 * the findings inside the review body. On the next run we list existing
 * reviews, find the one carrying our marker, and either:
 *
 *   - update it via `octokit.rest.pulls.updateReview` (PATCH) when found, or
 *   - create a fresh one via `octokit.rest.pulls.createReview` when missing.
 *
 * `updateReview` cannot change `commit_id`, so an updated review stays
 * anchored to the commit it was created on; the body's Commit line and marker
 * keep that anchor SHA rather than claiming the newest head.
 *
 * We deliberately use the PR Review API (`pulls.createReview` /
 * `pulls.updateReview`) — NOT the issue-comment API (`issues.createComment`).
 * Review edits are bounded (a single mutable record), the review anchors to
 * a specific commit, and inline comments can ride along on creation. Issue
 * comments have no edit body in the dedup sense — every "create" is permanent.
 *
 * Inline comment dedup:
 *   - On CREATION: inline comments (one per finding with file + line) are
 *     passed in the `comments` payload, scoped to the review.
 *   - On UPDATE: the GitHub REST API does NOT allow changing inline comments
 *     via `updateReview` (only the body is mutable). The body summary in
 *     edit mode carries the NEW / RESOLVED / CHANGED-SEVERITY counts so the
 *     PR author can see diff state without scrolling inline comments. Inline
 *     comment dedup is tracked as v0.3.4 follow-up work.
 *
 * Marker format is part of the contract — changing it requires a major
 * version bump (existing reviews would be orphaned, treated as "no marker
 * found" and left in place).
 *
 * No external deps. Caller supplies the octokit client (typically from
 * `actions/github-script`'s pre-authenticated `github` global). Pure
 * module-level pure functions + one async I/O function (`postReview`).
 */

import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  ReviewFinding,
  SeverityLevel,
} from './output-formatter.js';
import { ACTION_VERSION } from './version.js';
import { computeStatus } from './status-check.js';
import {
  isSeverity,
  normalizeRepoRelativePath,
  severityRank,
} from './output-formatter.js';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

/**
 * Minimal structural type for the octokit client surface we actually use.
 * Intentionally narrower than `@octokit/rest`'s full type — keeps this module
 * free of an octokit dependency (the workflow caller already holds the
 * client). Matches the methods exposed by `actions/github-script@7`'s
 * `github.rest.pulls.*` namespace.
 */
export interface OctokitLike {
  rest: {
    pulls: {
      listReviews(params: {
        owner: string;
        repo: string;
        pull_number: number;
        per_page?: number;
        page?: number;
      }): Promise<{ data: Array<ReviewListEntry> }>;
      createReview(params: {
        owner: string;
        repo: string;
        pull_number: number;
        commit_id: string;
        event?: 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES' | 'PENDING';
        body?: string;
        comments?: ReadonlyArray<ReviewInlineComment>;
      }): Promise<{ data: { id: number } }>;
      updateReview(params: {
        owner: string;
        repo: string;
        pull_number: number;
        review_id: number;
        body: string;
      }): Promise<unknown>;
    };
  };
}

/** Subset of the GitHub `Review` object — only fields we read. */
export interface ReviewListEntry {
  id: number;
  body?: string | null;
  commit_id?: string | null;
  user?: { login?: string | null } | null;
  state?: string | null;
}

/** Inline-comment payload shape accepted by `pulls.createReview`. */
export interface ReviewInlineComment {
  path: string;
  line: number;
  body: string;
}

export interface PostReviewOpts {
  octokit: OctokitLike;
  owner: string;
  repo: string;
  pull_number: number;
  /** SHA the review anchors to (PR head SHA on creation). */
  commit_sha: string;
  /** Normalized findings from `formatFindings`. */
  findings: ReadonlyArray<ReviewFinding>;
  /**
   * Severity floor for inline-comment generation — only findings at or above
   * the threshold become inline review comments on creation. Body summary
   * always lists every finding (no threshold), so a low finding a consumer
   * chose not to thread still appears in the review body.
   */
  severity_threshold: SeverityLevel;
  /**
   * Severity floor for the status row in the review body. Mirrors the
   * `fail_on` action input. Body summary includes the decision
   * (passed / failed) so the PR author sees the gate without scrolling.
   */
  fail_on: SeverityLevel;
  /**
   * Whether a repo-relative finding path exists in the checkout. Inline
   * comments are only sent for paths it accepts; the body lists every finding.
   * Defaults to checking `process.cwd()` (#784).
   */
  pathExists?: (path: string) => boolean;
}

export interface PostReviewResult {
  review_id: number;
  action: 'created' | 'updated';
  /** SHA that ended up in the session marker (matches `commit_sha` on success). */
  marker_sha: string;
  /**
   * True when at least one inline comment the findings called for was not
   * posted: the path filter dropped it (#784, #789), GitHub rejected them with
   * 422 and the review was created body-only (#713, #722), or the review was
   * updated in place (updateReview accepts only a body) (#727). The body still
   * lists every finding.
   */
  inline_comments_dropped: boolean;
  /**
   * Every attempted inline comment location lost when GitHub rejected the
   * review with HTTP 422 on creation and it was re-posted body-only (#795,
   * #809). GitHub rejects the whole review, so all attempted threads were
   * lost. Empty when no 422 occurred, when no inline comment was attempted,
   * on path-filter drops, or on the update path.
   */
  inline_comments_rejected: Array<{ path: string; line: number }>;
  /**
   * The subset of `inline_comments_rejected` that GitHub's 422 error payload
   * named by `path` and `line` (#815). Usually empty: GitHub often rejects
   * the whole review with a generic validation error, so callers that need
   * the complete lost batch read `inline_comments_rejected`.
   */
  inline_comments_rejected_named: Array<{ path: string; line: number }>;
}

// ---------------------------------------------------------------------------
// Session marker (contract — do not change without major version bump)
// ---------------------------------------------------------------------------

/**
 * HTML comment embedded in the review body. Anchors us to a specific
 * commit so subsequent runs (new push / re-run) can find the existing
 * review and PATCH it instead of POSTing a duplicate.
 *
 * GitHub's parser strips hidden HTML comments in PR review bodies for
 * rendering, so it never appears to humans. The leading/trailing whitespace
 * is intentional — `<!-- ... -->` with no surrounding content renders as
 * a true comment node, not as part of the visible Markdown.
 */
export const SESSION_MARKER_PREFIX = '<!-- ai-review-session:';

const SESSION_SHA_RE = /^(?:[a-fA-F0-9]{40}|[a-fA-F0-9]{64})$/;

/** Build the marker for a given commit SHA. */
export function buildSessionMarker(commitSha: string): string {
  return `${SESSION_MARKER_PREFIX}${commitSha} -->`;
}

/**
 * Extract the commit SHA from a review body that contains our marker.
 *
 * Returns `null` when:
 *   - body is empty / missing,
 *   - the marker is absent (foreign review),
 *   - the marker is malformed (corrupted truncation, wrong SHA length, etc.).
 *
 * The malformed-fallback is load-bearing — TASKS row 102 demands a fresh
 * review in that case so we never silently overwrite a stranger's review.
 */
export function parseSessionMarker(body: string | null | undefined): string | null {
  if (typeof body !== 'string' || body.length === 0) return null;
  const match = body.match(/<!-- ai-review-session:([a-fA-F0-9]+) -->/);
  if (!match || !match[1]) return null;
  const sha = match[1];
  // GitHub's SHA-1 repositories use 40 hex chars; SHA-256 repositories use 64.
  // `buildSessionMarker` embeds whatever it is given, so accepting only 40 made
  // every run on a SHA-256 repository take the CREATE path (audit #425).
  // The marker is read back verbatim too: uppercase hex used to be written by
  // the builder and rejected here, breaking dedup (#738).
  if (!SESSION_SHA_RE.test(sha)) return null;
  return sha;
}

// ---------------------------------------------------------------------------
// Body rendering
// ---------------------------------------------------------------------------

/**
 * Render the review body — Markdown summary + JSON snapshot of findings
 * embedded after the marker so subsequent runs can compute a set-diff.
 *
 * The JSON snapshot is wrapped in a fenced code block; Markdown renders it
 * as a collapsible view in the GH PR UI. We keep it short and parseable.
 */
export function renderReviewBody(opts: {
  commitSha: string;
  findings: ReadonlyArray<ReviewFinding>;
  failOn: SeverityLevel;
  diff?: ReviewFindingsDiff;
}): string {
  const { commitSha, findings, failOn, diff } = opts;
  const counts = countBySeverity(findings);
  const status = computeBodyStatus(findings, failOn);

  const lines: string[] = [];
  lines.push(`## AI Code Review (agents-market pipeline-action v${ACTION_VERSION})`);
  lines.push('');
  lines.push(`**Status:** ${status.badge} ${status.label}`);
  lines.push(`**Findings:** ${findings.length} total · `
    + `🔴 ${counts.critical} critical · 🟠 ${counts.high} high · 🟡 ${counts.medium} medium · 🔵 ${counts.low} low`);
  lines.push(`**Commit:** \`${commitSha.slice(0, 12)}\``);

  if (diff) {
    lines.push('');
    lines.push(`**Diff vs. previous run on this PR:**`);
    lines.push(`- 🆕 ${diff.newFindings.length} new finding(s)`);
    lines.push(`- ✅ ${diff.resolvedFindings.length} resolved (no longer present)`);
    lines.push(`- 🔁 ${diff.changedSeverity.length} severity change(s)`);
  }

  lines.push('');
  lines.push(buildSessionMarker(commitSha));
  lines.push('');

  // Embedded snapshot — must be valid JSON, fenced so GH renders it as a
  // collapsible block instead of inline. Empty array serializes to `[]`.
  lines.push('```json');
  lines.push(JSON.stringify(findings));
  lines.push('```');

  return lines.join('\n');
}

/** Render a single inline-comment body for a finding. Stable, deterministic. */
export function renderInlineCommentBody(f: ReviewFinding): string {
  const emoji = severityEmoji(f.severity);
  const cwe = f.cwe ? ` \`${f.cwe}\`` : '';
  const conf = Math.round(f.confidence * 100);
  const head = `${emoji} **${f.severity.toUpperCase()}**${cwe} (conf ${conf}%): ${f.message}`;
  if (f.recommendation && f.recommendation.length > 0) {
    return `${head}\n\n💡 ${f.recommendation}`;
  }
  return head;
}

// ---------------------------------------------------------------------------
// Diff logic
// ---------------------------------------------------------------------------

export interface ReviewFindingsDiff {
  /** Findings present in the new set but not in the previous one. */
  newFindings: ReviewFinding[];
  /** Findings present in the previous set but no longer in the new one. */
  resolvedFindings: ReviewFinding[];
  /** Findings present in both but with different severity. */
  changedSeverity: Array<{ before: ReviewFinding; after: ReviewFinding }>;
  /** Count of unchanged findings (for the row "X unchanged"). */
  unchanged: number;
}

/**
 * Compute the set-diff between two finding arrays. Identity key is
 * `(file, line, cwe, message)` — same key across runs with different
 * severity registers as a severity change (not new + resolved).
 *
 * Order in the output:
 *   - `newFindings`     — in input order of `next`.
 *   - `resolvedFindings` — in input order of `prev`.
 *   - `changedSeverity` — in input order of `next`.
 */
export function diffFindings(
  prev: ReadonlyArray<ReviewFinding>,
  next: ReadonlyArray<ReviewFinding>,
): ReviewFindingsDiff {
  const prevByKey = new Map<string, ReviewFinding>();
  const nextByKey = new Map<string, ReviewFinding>();
  for (const f of prev) prevByKey.set(findingKey(f), f);
  for (const f of next) nextByKey.set(findingKey(f), f);

  const newFindings: ReviewFinding[] = [];
  const resolvedFindings: ReviewFinding[] = [];
  const changedSeverity: Array<{ before: ReviewFinding; after: ReviewFinding }> = [];
  let unchanged = 0;

  for (const [key, nextF] of nextByKey.entries()) {
    const prevF = prevByKey.get(key);
    if (prevF === undefined) {
      newFindings.push(nextF);
      continue;
    }
    if (prevF.severity !== nextF.severity) {
      changedSeverity.push({ before: prevF, after: nextF });
    } else {
      unchanged += 1;
    }
  }

  for (const [key, prevF] of prevByKey.entries()) {
    if (!nextByKey.has(key)) {
      resolvedFindings.push(prevF);
    }
  }

  return { newFindings, resolvedFindings, changedSeverity, unchanged };
}

/** Stable identity key for a finding — used by `diffFindings`. */
export function findingKey(f: ReviewFinding): string {
  return [
    f.file,
    f.line !== undefined ? String(f.line) : '',
    f.cwe ?? '',
    f.message,
  ].join('::');
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Idempotent: posts a new review when no existing review carries our
 * session marker, otherwise edits the matching review (PATCH). The
 * resulting `review_id` is stable across runs and suitable for downstream
 * correlation (e.g. analytics, test assertions).
 *
 * When `findings` is empty AND no existing review is found, this STILL
 * posts a fresh "no issues found" review — preserves a single-record-per-PR
 * contract. Returns `{ action: 'created' }` so the caller can distinguish.
 *
 * Implementation contract:
 *   - Always uses `octokit.rest.pulls.{createReview,updateReview}` —
 *     never `issues.createComment`.
 *   - Never silently overwrites a stranger's review: parse failures fall
 *     through to fresh-create (test 3 covers this).
 *   - Reads every page of `pulls.listReviews` (100 per page) until a short
 *     page ends the listing, so a marker review beyond the first 100 prior
 *     reviews is still found instead of creating duplicates (#961).
 */
export async function postReview(opts: PostReviewOpts): Promise<PostReviewResult> {
  const {
    octokit,
    owner,
    repo,
    pull_number,
    commit_sha,
    findings,
    severity_threshold,
    fail_on,
    pathExists = defaultPathExists,
  } = opts;

  // 1. List existing reviews on every page. GitHub returns reviews oldest
  //    first; scanning to the last page keeps the newest marker match and
  //    avoids duplicate reviews on PRs with more than 100 reviews (#961).
  const reviewsPerPage = 100;
  let existingReview: ReviewListEntry | null = null;
  for (let page = 1; ; page += 1) {
    const reviewsResponse = await octokit.rest.pulls.listReviews({
      owner,
      repo,
      pull_number,
      per_page: reviewsPerPage,
      page,
    });
    const pageReview = findExistingReview(reviewsResponse.data);
    if (pageReview !== null) existingReview = pageReview;
    if (reviewsResponse.data.length < reviewsPerPage) break;
  }

  if (existingReview !== null) {
    // 2. EDIT path — updateReview. The review's commit_id is immutable, so
    //    keep its original anchor in the body and marker; stamping the new
    //    SHA claimed coverage of a commit the review is not anchored to
    //    (#728). A blank commit_id counts as absent so the marker SHA still
    //    anchors the review (#734); the body diff is computed against the
    //    previous snapshot.
    // findExistingReview only returns reviews whose marker parses, so the
    // marker SHA is always present and safe to write back (#765, #771).
    const markerSha = parseSessionMarker(existingReview.body)!;
    const commitId = existingReview.commit_id?.trim();
    const anchorSha =
      commitId && SESSION_SHA_RE.test(commitId) ? commitId : markerSha;
    const previousSnapshot = parseEmbeddedFindings(existingReview.body);
    const diff = diffFindings(previousSnapshot, [...findings]);

    const newBody = renderReviewBody({
      commitSha: anchorSha,
      findings,
      failOn: fail_on,
      diff,
    });

    await octokit.rest.pulls.updateReview({
      owner,
      repo,
      pull_number,
      review_id: existingReview.id,
      body: newBody,
    });

    return {
      review_id: existingReview.id,
      action: 'updated',
      marker_sha: anchorSha,
      // updateReview can only change the body; no inline comments are posted
      // for this run and the old threads stay on the old commit (#727).
      inline_comments_dropped: true,
      inline_comments_rejected: [],
      inline_comments_rejected_named: [],
    };
  }

  // A marker embedding a non-40/64-hex SHA can never be parsed back, so every
  // push would create a duplicate review (#755). The update path writes
  // anchorSha, so only the create path needs commit_sha validated (#761).
  if (!SESSION_SHA_RE.test(commit_sha)) {
    throw new Error(
      `postReview: commit_sha must be a 40- or 64-character hex SHA ` +
        `(got ${JSON.stringify(commit_sha)})`,
    );
  }

  // 3. CREATE path — fresh review with inline comments for every finding
  //    that has a (file, line) location. We do NOT rely on the runtime
  //    deduping for inline comments in v0.3.3 — body-level dedup is the
  //    primary mechanism. Inline comments stay with the original review
  //    until the next CREATE (i.e. when the marker is gone, e.g. user
  //    resolved the thread manually).
  // Only the inline threads obey the threshold; the body above lists every
  // finding, as the option's contract says.
  const inlineFindings =
    severity_threshold === 'all' || !isSeverity(severity_threshold)
      ? [...findings]
      : findings.filter((f) => severityRank(f.severity) >= severityRank(severity_threshold));
  // One hallucinated or absolute path makes GitHub reject the entire review
  // with 422 and drop every inline thread; the body still lists all findings (#784).
  const candidateComments = buildInlineComments(inlineFindings);
  const inlineComments: ReviewInlineComment[] = [];
  for (const comment of candidateComments) {
    const path = normalizeRepoRelativePath(comment.path);
    if (path === null || !pathExists(path)) continue;
    inlineComments.push({ ...comment, path });
  }
  const body = renderReviewBody({
    commitSha: commit_sha,
    findings,
    failOn: fail_on,
  });

  const reviewParams = {
    owner,
    repo,
    pull_number,
    commit_id: commit_sha,
    event: 'COMMENT' as const,
    body,
  };
  let created: { data: { id: number } };
  let inlineCommentsDropped = inlineComments.length < candidateComments.length;
  let inlineCommentsRejected: Array<{ path: string; line: number }> = [];
  let inlineCommentsRejectedNamed: Array<{ path: string; line: number }> = [];
  try {
    created = await octokit.rest.pulls.createReview({
      ...reviewParams,
      ...(inlineComments.length > 0 ? { comments: inlineComments } : {}),
    });
  } catch (err) {
    // GitHub checks every inline comment's line against the diff and rejects
    // the WHOLE review with 422 when one is off (the model reported a stale
    // or out-of-range line). The body carries the summary and every finding,
    // so fall back to it comment-less instead of publishing nothing (#713);
    // the result flag tells the caller the inline threads were lost (#722),
    // the list reports the whole attempted batch that was lost (#795, #809),
    // and the named subset keeps any location the payload pointed at (#815).
    const status = (err as { status?: number } | null)?.status;
    if (status !== 422 || inlineComments.length === 0) throw err;
    inlineCommentsDropped = true;
    inlineCommentsRejected = inlineComments.map(({ path, line }) => ({ path, line }));
    inlineCommentsRejectedNamed = namedRejectedInlineCommentLocations(err, inlineComments);
    created = await octokit.rest.pulls.createReview(reviewParams);
  }

  return {
    review_id: created.data.id,
    action: 'created',
    marker_sha: commit_sha,
    inline_comments_dropped: inlineCommentsDropped,
    inline_comments_rejected: inlineCommentsRejected,
    inline_comments_rejected_named: inlineCommentsRejectedNamed,
  };
}

/**
 * The attempted inline locations a 422 error payload named by `path` and
 * `line`, if any. GitHub usually returns `{resource, field, code, message}`
 * with no location, so an empty result is normal and callers still get the
 * complete lost batch from `inline_comments_rejected` (#815).
 */
function namedRejectedInlineCommentLocations(
  err: unknown,
  inlineComments: ReadonlyArray<ReviewInlineComment>,
): Array<{ path: string; line: number }> {
  const data = (err as { response?: { data?: unknown } } | null)?.response?.data as
    | { errors?: unknown }
    | undefined;
  if (!Array.isArray(data?.errors)) return [];

  const named: Array<{ path: string; line: number }> = [];
  for (const entry of data.errors) {
    if (!entry || typeof entry !== 'object') continue;
    const { path, line } = entry as { path?: unknown; line?: unknown };
    if (typeof path !== 'string' || typeof line !== 'number') continue;
    const match = inlineComments.find((c) => c.path === path && c.line === line);
    if (match && !named.some((c) => c.path === match.path && c.line === match.line)) {
      named.push({ path: match.path, line: match.line });
    }
  }
  return named;
}

// ---------------------------------------------------------------------------
// Internal helpers (exported for tests; not part of the public API surface)
// ---------------------------------------------------------------------------

/**
 * Locate the existing PR review carrying our session marker.
 *
 * Returns `null` when no review carries a parseable marker. Foreign reviews
 * (no marker) are ignored — never edited, never replaced. If multiple
 * reviews carry the marker (defensive — should not happen in practice),
 * the most recent one wins: GitHub lists reviews in chronological order
 * (oldest first), so the last match in the listing is the newest.
 */
export function findExistingReview(
  reviews: ReadonlyArray<ReviewListEntry>,
): ReviewListEntry | null {
  // GitHub returns reviews oldest-first; iterating from the end selects the
  // most recent match if duplicates somehow accumulated.
  for (let i = reviews.length - 1; i >= 0; i--) {
    const r = reviews[i];
    if (r === undefined) continue;
    const sha = parseSessionMarker(r.body);
    if (sha !== null) return r;
  }
  return null;
}

/**
 * Parse the embedded ` ```json ... ``` ` findings snapshot out of a review
 * body. Returns `[]` on parse failure — never throws. Caller treats empty
 * as "previous run had no findings" (so the next diff will report every
 * current finding as `new`).
 */
export function parseEmbeddedFindings(body: string | null | undefined): ReviewFinding[] {
  if (typeof body !== 'string' || body.length === 0) return [];
  // The fenced block is always rendered last by `renderReviewBody`.
  const match = body.match(/```json\n([\s\S]*?)\n```/);
  if (!match || !match[1]) return [];
  try {
    const parsed: unknown = JSON.parse(match[1]);
    if (!Array.isArray(parsed)) return [];
    const out: ReviewFinding[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      // Defensive normalization — we don't trust our own persisted JSON
      // blindly (handles a future case where the schema drifts).
      const severity = obj['severity'];
      const message = obj['message'];
      if (!isSeverity(severity) || typeof message !== 'string') continue;
      const finding: ReviewFinding = {
        severity,
        message,
        file: typeof obj['file'] === 'string' ? obj['file'] : '',
        confidence:
          typeof obj['confidence'] === 'number' && Number.isFinite(obj['confidence'])
            ? obj['confidence']
            : 0,
      };
      if (typeof obj['line'] === 'number' && Number.isFinite(obj['line'])) {
        finding.line = Math.trunc(obj['line']);
      }
      if (typeof obj['cwe'] === 'string') finding.cwe = obj['cwe'];
      if (typeof obj['recommendation'] === 'string') {
        finding.recommendation = obj['recommendation'];
      }
      out.push(finding);
    }
    return out;
  } catch {
    return [];
  }
}

function defaultPathExists(file: string): boolean {
  try {
    // Relative finding paths belong to the checkout, not the step's cwd (#909).
    return statSync(resolve(process.env.GITHUB_WORKSPACE ?? process.cwd(), file)).isFile();
  } catch {
    return false;
  }
}

/** Build the inline-comment array for `createReview`. Filters to findings with locations. */
export function buildInlineComments(
  findings: ReadonlyArray<ReviewFinding>,
): ReviewInlineComment[] {
  const out: ReviewInlineComment[] = [];
  for (const f of findings) {
    if (typeof f.line !== 'number' || f.file.length === 0) continue;
    out.push({
      path: f.file,
      line: f.line,
      body: renderInlineCommentBody(f),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tiny pure helpers (also exported for tests)
// ---------------------------------------------------------------------------

/** Per-severity aggregate count, in `{ critical, high, medium, low }` order. */
export function countBySeverity(
  findings: ReadonlyArray<ReviewFinding>,
): { critical: number; high: number; medium: number; low: number } {
  const out = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    out[f.severity] += 1;
  }
  return out;
}

interface BodyStatus {
  badge: '✅' | '❌';
  label: 'passed' | 'failed';
}

/**
 * Mirrors `computeStatus` from `status-check.ts` but kept inline to avoid
 * a circular import (this module is consumed by the workflow, which may
 * not have wired up `status-check.ts`). Logic identical to the action's
 * canonical status computation.
 */
function computeBodyStatus(
  findings: ReadonlyArray<ReviewFinding>,
  failOn: SeverityLevel,
): BodyStatus {
  // The body and the status output must agree, including `fail_on: all`,
  // where one low finding fails the check. This used to fall back to
  // 'critical' for 'all' and showed a green badge next to a red gate.
  const { status } = computeStatus([...findings], failOn);
  return status === 'failed'
    ? { badge: '❌', label: 'failed' }
    : { badge: '✅', label: 'passed' };
}

function severityEmoji(s: ReviewFinding['severity']): string {
  switch (s) {
    case 'critical': return '🔴';
    case 'high': return '🟠';
    case 'medium': return '🟡';
    case 'low': return '🔵';
  }
}
