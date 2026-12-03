/**
 * GitHub Actions status-check computation.
 *
 * Given a flat `ReviewFinding[]` and a `failOn` severity level, derive a
 * pass/fail decision + the highest severity seen + a count of findings
 * that triggered the failure. Designed to feed three new action outputs:
 *
 *   - `status`            — `'passed' | 'failed'`
 *   - `failed_count`      — number of findings with severity >= `failOn`
 *   - `max_severity`      — highest severity seen (or `null` for none)
 *
 * The action does NOT call the GitHub API — callers (web3eco repos) read
 * these outputs and post the status via `gh api` or
 * `actions/github-script`. This module is pure: easy to unit test, easy
 * to embed.
 */

import {
  severityRank,
  isSeverity,
  type ReviewFinding,
  type Severity,
  type SeverityLevel,
} from './output-formatter.js';

/** Final pass/fail decision for the action step. */
export type StatusDecision = 'passed' | 'failed';

export interface StatusResult {
  status: StatusDecision;
  /** Number of findings with severity >= `failOn`. */
  failed_count: number;
  /** Highest severity observed across all findings (`null` if none). */
  max_severity: Severity | null;
}

/**
 * Compute the action's pass/fail decision.
 *
 * `failOn` semantics:
 *   - `'critical'` — any critical finding fails the check (default).
 *   - `'high'`     — critical OR high fails.
 *   - `'medium'`   — critical/high/medium fails.
 *   - `'low'`      — every finding fails.
 *   - `'all'`      — same as `'low'` (any finding = fail).
 *
 * Unknown `failOn` falls back to `'critical'` (the safe default — never
 * silently greenwash a critical finding).
 */
export function computeStatus(
  findings: ReviewFinding[],
  failOn: SeverityLevel = 'critical',
): StatusResult {
  const resolvedFailOn: SeverityLevel = isSeverity(failOn) || failOn === 'all' ? failOn : 'critical';

  if (findings.length === 0) {
    return { status: 'passed', failed_count: 0, max_severity: null };
  }

  let maxSeverity: Severity | null = null;
  let maxRank = 0;
  for (const f of findings) {
    const rank = severityRank(f.severity);
    if (rank > maxRank) {
      maxRank = rank;
      maxSeverity = f.severity;
    }
  }

  const failOnRank = resolvedFailOn === 'all' ? 1 : severityRank(resolvedFailOn);
  let failed = 0;
  for (const f of findings) {
    if (severityRank(f.severity) >= failOnRank) failed += 1;
  }

  return {
    status: failed > 0 ? 'failed' : 'passed',
    failed_count: failed,
    max_severity: maxSeverity,
  };
}

/**
 * Read the `fail_on` action input via the env var. Mirrors
 * `readSeverityThresholdFromEnv` — bypasses `src/inputs.ts` (Agent B's
 * territory) so this module is self-contained.
 *
 * Default = `'critical'` — any critical finding fails the check.
 */
export function readFailOnFromEnv(env: NodeJS.ProcessEnv = process.env): SeverityLevel {
  const raw = env['INPUT_FAIL_ON'];
  if (!raw || raw.length === 0) return 'critical';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'all') return 'all';
  if (isSeverity(normalized)) return normalized;
  return 'critical';
}
