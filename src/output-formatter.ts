/**
 * Output formatting for PR-review style pipelines.
 *
 * Pipeline actions produce `Record<stage_id, string>` where each value is the
 * raw stage output text (usually a JSON string per `output_format:
 * structured_json`). Many of our wedges — `code-review-security-audit`,
 * `api-design-reviewer`,
 * `style-review` — emit arrays of `findings` with severity, file/line,
 * description, CWE, confidence, recommendation. This module:
 *
 *   1. Parses each stage output (JSON first, regex fallback for plain text).
 *   2. Normalizes the various field-name conventions used by our wedges
 *      (`path`/`file`, `description`/`message`, `cwe_id`/`cwe`,
 *      `fix_suggestion`/`recommendation`) into a single canonical
 *      `ReviewFinding` shape.
 *   3. Merges findings across stages and deduplicates by
 *      `(file, line, cwe)` — keep the highest-confidence occurrence.
 *   4. Filters by severity threshold (`critical > high > medium > low`).
 *
 * Designed to be wired by `run.ts` after `runPipelineV2` returns. Agent B
 * owns `run.ts`; this module is self-contained so the wiring is a one-line
 * `formatFindings(result.outputs)` call when Agent B picks it up.
 */

import { parseLocation } from '@agentsmarket/pipeline-runtime';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

/** User-facing severity levels — adds the `'all'` sentinel. */
export type SeverityLevel = Severity | 'all';

/** Canonical finding shape used by all output-key consumers. */
export interface ReviewFinding {
  severity: Severity;
  /** File path relative to the repo. Empty string when unknown. */
  file: string;
  /** 1-based line number, `undefined` for file-level findings. */
  line?: number;
  /** Human-readable description of the issue. */
  message: string;
  /** CWE identifier (e.g. `"CWE-89"`), optional. */
  cwe?: string;
  /** Confidence 0..1. Clamped on parse. */
  confidence: number;
  /** Optional remediation hint. */
  recommendation?: string;
}

/** Aggregate counts — output as `findings_count_json` and rendered in summary. */
export interface FindingsCount {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

/** Empty counts — handy for tests and the no-findings path. */
export const EMPTY_FINDINGS_COUNT: FindingsCount = {
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
};

/** Severity ordering — higher number = more severe. */
const SEVERITY_RANK: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const VALID_SEVERITIES: ReadonlySet<Severity> = new Set([
  'critical',
  'high',
  'medium',
  'low',
]);

const VALID_SEVERITY_LEVELS: ReadonlySet<SeverityLevel> = new Set([
  'critical',
  'high',
  'medium',
  'low',
  'all',
]);

/** True for any of the four severity labels. `'all'` is the sentinel. */
export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && VALID_SEVERITIES.has(value as Severity);
}

/** True for any of the four severity labels OR `'all'`. */
export function isSeverityLevel(value: unknown): value is SeverityLevel {
  return typeof value === 'string' && VALID_SEVERITY_LEVELS.has(value as SeverityLevel);
}

/** Severity rank — `undefined` ranks below `low` (treated as unknown). */
export function severityRank(severity: Severity | string | undefined): number {
  if (severity === undefined) return 0;
  if (isSeverity(severity)) return SEVERITY_RANK[severity];
  return 0;
}

/**
 * Read the `severity_threshold` action input via the env var. Agent B owns
 * `src/inputs.ts` and the typed `ActionInputs` interface — to avoid coupling,
 * this module reads `process.env.INPUT_SEVERITY_THRESHOLD` directly.
 * Default = `'low'` for backward compatibility (the existing summary has
 * always shown all severities).
 */
export function readSeverityThresholdFromEnv(env: NodeJS.ProcessEnv = process.env): SeverityLevel {
  const raw = env['INPUT_SEVERITY_THRESHOLD'];
  if (!raw || raw.length === 0) return 'low';
  const normalized = raw.trim().toLowerCase();
  if (isSeverityLevel(normalized)) return normalized;
  return 'low';
}

/**
 * Per-finding drop counters populated by `formatFindingsWithStats`.
 *
 * Surfacing pipeline-shape problems (LLM did not declare required fields
 * like `file`) without spamming the action log — the caller emits a single
 * `findings_skipped_no_metadata` output and a notice when the counter is
 * non-zero. See TASKS row 113 for the bug this guards against:
 * `analyze_style:73` style inline-comment failures caused by LLM emitting
 * `region`/`line_range` instead of `file`/`line`, then the action falling
 * back to the stageId as `file` and the wrapper pushing that bogus path
 * to the GitHub PR comments API (HTTP 422 "could not be resolved").
 */
export interface FormatStats {
  /**
   * Findings dropped because their `file` defaulted to the stageId —
   * i.e., the LLM did not declare a real path. Dropped from `findings_json`
   * so downstream steps (inline comments, SARIF upload, webhook) never see
   * a bogus path like `analyze_style`.
   */
  no_file: number;
}

/** Result tuple from `formatFindingsWithStats`. */
export interface FormatResult {
  findings: ReviewFinding[];
  stats: FormatStats;
}

/**
 * Parse + merge + dedupe pipeline output into a flat `ReviewFinding[]`.
 *
 * Input shape: `Record<stage_id, string>` — the raw `result.outputs` from
 * `runPipelineV2`. Each string may be:
 *   - JSON object with `findings: ReviewFinding[]`
 *   - JSON array of findings
 *   - A single finding JSON object
 *   - Plain text (regex best-effort fallback)
 *
 * Unknown / malformed inputs are skipped silently — never thrown. We want
 * summary rendering to keep working even when a stage misbehaves.
 *
 * Findings that lacked `file` metadata carry an empty `file` and are
 * dropped here so they never reach downstream steps with a bogus path.
 * The drop count is observable via `formatFindingsWithStats`; this
 * function preserves its old signature for back-compat with v0.3.x
 * callers and existing tests.
 */
export function formatFindings(rawOutput: unknown): ReviewFinding[] {
  return formatFindingsWithStats(rawOutput).findings;
}

/**
 * Same as `formatFindings` but also reports counts of findings dropped
 * because the LLM omitted required metadata. Use this from `run.ts` so
 * the action emits a `findings_skipped_no_metadata` output + a notice
 * when the LLM misbehaves — operators see the problem instead of just
 * "stage ran, returned 0 findings".
 */
export function formatFindingsWithStats(rawOutput: unknown): FormatResult {
  const emptyStats = (): FormatStats => ({ no_file: 0 });
  if (rawOutput === null || rawOutput === undefined) {
    return { findings: [], stats: emptyStats() };
  }
  if (typeof rawOutput !== 'object') {
    return { findings: [], stats: emptyStats() };
  }

  const stageOutputs = rawOutput as Record<string, unknown>;
  const merged: ReviewFinding[] = [];
  const dropped: ReviewFinding[] = [];

  for (const [stageId, value] of Object.entries(stageOutputs)) {
    if (value === null || value === undefined) continue;
    const stageFindings = parseStageOutput(value, stageId);
    for (const f of stageFindings) {
      // A finding with no file carries an empty string, never the stage id:
      // a real path that happens to equal the stage id ('index.ts') must not
      // be mistaken for missing metadata (#705). It is not a repository path:
      // the inline-comment API rejects it with 422, and SARIF would anchor an
      // alert to a file that does not exist (#642). Line-level findings are
      // dropped; file-level ones keep their place in the summary with no path.
      if (f.file === '' && f.line !== undefined) {
        dropped.push(f);
        continue;
      }
      merged.push(f);
    }
  }

  // Count distinct dropped findings after dedupe, matching findings_json: two
  // stages reporting the same metadata-less finding are one problem (#778).
  const stats: FormatStats = { no_file: dedupeFindings(dropped).length };
  return { findings: dedupeFindings(merged), stats };
}

/**
 * Parse a single stage's output value into findings. `stageId` is used as
 * the `file` fallback when the finding does not declare one (file-level
 * findings or regex-extracted text without a path).
 */
function parseStageOutput(value: unknown, stageId: string): ReviewFinding[] {
  if (typeof value === 'string') {
    return parseStringStageOutput(value, stageId);
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => normalizeFinding(entry, stageId))
      .filter((f): f is ReviewFinding => f !== null);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj['findings'])) {
      return obj['findings']
        .map((entry) => normalizeFinding(entry, stageId))
        .filter((f): f is ReviewFinding => f !== null);
    }
    const normalized = normalizeFinding(obj, stageId);
    return normalized === null ? [] : [normalized];
  }
  return [];
}

/**
 * Try to parse the string as JSON. On failure, fall back to regex
 * best-effort extraction. The fallback is intentionally lossy — it catches
 * obvious "severity word + filename + optional line number" patterns.
 */
function parseStringStageOutput(raw: string, stageId: string): ReviewFinding[] {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return [];

  // 1) Try JSON.
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parseStageOutput(parsed, stageId);
  } catch {
    // not JSON — fall through to regex
  }

  // 2) Regex fallback — best-effort, documented as lossy.
  return extractFromText(trimmed);
}

/** True for a token that looks like a repo path: a slash or a file extension. */
function isPathLike(candidate: string): boolean {
  return candidate.includes('/') || /\.[A-Za-z0-9][A-Za-z0-9._-]*$/.test(candidate);
}

/**
 * Regex fallback for plain-text outputs (rare in our wedges, but the
 * the `code-review-security-audit` wedge and the `gh api` error
 * envelopes occasionally produce text-only output).
 *
 * Patterns matched (case-insensitive):
 *   `critical|high|medium|low ... in <path>[:<line>]` — file/line attached
 *   `CWE-\d+` anywhere in the message line — captured as `cwe`
 *
 * Confidence is fixed at 0.5 for regex hits (lower than a structured parse
 * so the dedupe keeps the structured version when both exist).
 */
function extractFromText(text: string): ReviewFinding[] {
  const findings: ReviewFinding[] = [];
  const lines = text.split(/\r?\n/);
  const sevRe = /\b(critical|high|medium|low)\b/i;
  const locRe = /(?:in|at)\s+([^\s:;,)]+)(?::(\d+))?/i;
  const cweRe = /CWE-\d+/i;

  for (const line of lines) {
    const sevMatch = line.match(sevRe);
    if (!sevMatch) continue;
    const sevRaw = sevMatch[1].toLowerCase();
    if (!sevRaw || !isSeverity(sevRaw)) continue;

    const locMatch = line.match(locRe);
    const candidate = locMatch?.[1];
    // Prose after 'in'/'at' ("race condition in the counter") is not a path;
    // only accept a token that contains a slash or a file extension, so the
    // empty-file handling counts it instead of feeding SARIF/inline comments
    // a bogus path (#726, #877).
    const file = candidate !== undefined && isPathLike(candidate) ? candidate : '';
    const lineNumRaw = locMatch?.[2];
    const lineNum = lineNumRaw !== undefined ? Number.parseInt(lineNumRaw, 10) : NaN;
    const cweMatch = line.match(cweRe);
    const cwe = cweMatch?.[0];

    findings.push({
      severity: sevRaw,
      file,
      ...(Number.isFinite(lineNum) ? { line: lineNum } : {}),
      message: line.trim().slice(0, 500),
      ...(cwe !== undefined ? { cwe } : {}),
      confidence: 0.5,
    });
  }
  return findings;
}

/**
 * Normalize a raw object into a `ReviewFinding`. Returns `null` when the
 * input lacks the required `message`/`description` field — we cannot emit
 * a finding with no description (every consumer expects a string).
 *
 * A missing file becomes `''`, not the stage id: the two used to be
 * indistinguishable, so a real file named like the stage ('index.ts') was
 * dropped as metadata-less (#705). `stageId` stays in the signature for
 * callers and tests that pass it positionally.
 */
export function normalizeFinding(raw: unknown, stageId: string): ReviewFinding | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const severityRaw = obj['severity'];
  if (!isSeverity(severityRaw)) return null;

  const message =
    stringOr(obj['message']) ??
    stringOr(obj['description']) ??
    stringOr(obj['detail']) ??
    stringOr(obj['title']);
  if (message === null) return null;

  const explicitFile = stringOr(obj['file']) ?? stringOr(obj['path']);
  const location = stringOr(obj['location']);
  let locationFile = '';
  let locationLine: number | undefined;
  if (location !== null) {
    // LLM findings often spell the line inside location ("path:42",
    // "path:5-7 (note)"); it also arrives alongside `file`, where ignoring it
    // dropped the line (#777, #783, #854). A path-shaped token only — the
    // regex path applies the same guard so regex and structured outputs
    // agree on prose and bare-number answers (#877, #878). A bare line
    // (":42") has an empty path and still belongs to the finding's file.
    const parsed = parseLocation(location);
    if (parsed.path === '' || isPathLike(parsed.path)) {
      locationFile = parsed.path;
      if (parsed.start_line !== null && parsed.start_line > 0) {
        locationLine = parsed.start_line;
      }
    }
  }
  const file = explicitFile ?? locationFile;
  // A differing file+location pair names different files; the location line
  // belongs to the other file and must not anchor this one (#860). Paths
  // written independently can differ in spelling (./, //, case) or the
  // location can name only a line; compare normalized paths (#866).
  const lineFromLocation =
    locationLine !== undefined &&
    (explicitFile === null || pathsMatchForLocation(explicitFile, locationFile));

  const lineRaw = obj['line'] ?? obj['line_number'] ?? obj['lineNumber'];
  let line: number | undefined;
  if (typeof lineRaw === 'number' && Number.isFinite(lineRaw) && lineRaw > 0) {
    line = Math.trunc(lineRaw);
  } else if (lineFromLocation) {
    line = locationLine;
  }

  const cweRaw =
    stringOr(obj['cwe']) ??
    stringOr(obj['cwe_id']) ??
    stringOr(obj['cweId']);
  let cwe: string | undefined;
  if (cweRaw !== null) {
    const normalized = cweRaw.match(/CWE-\d+/i)?.[0];
    if (normalized !== undefined) cwe = normalized.toUpperCase();
  }

  let confidence = 0;
  if (typeof obj['confidence'] === 'number' && Number.isFinite(obj['confidence'])) {
    confidence = clamp01(obj['confidence']);
  }

  const recommendation =
    stringOr(obj['recommendation']) ??
    stringOr(obj['fix_suggestion']) ??
    stringOr(obj['fix']) ??
    stringOr(obj['remediation']) ??
    undefined;

  const finding: ReviewFinding = {
    severity: severityRaw,
    file,
    ...(line !== undefined ? { line } : {}),
    message,
    confidence,
    ...(cwe !== undefined ? { cwe } : {}),
    ...(recommendation !== null && recommendation !== undefined
      ? { recommendation }
      : {}),
  };
  return finding;
}

/** Normalize a repo-relative path for identity checks; null if not one. */
export function normalizeRepoRelativePath(file: string): string | null {
  if (file.length === 0 || file.includes('\0') || file.includes('\\')) return null;
  if (file.startsWith('/') || /^[A-Za-z]:/.test(file)) return null;
  const segments = file.split('/').filter((segment) => segment.length > 0 && segment !== '.');
  if (segments.length === 0 || segments.includes('..')) return null;
  return segments.join('/');
}

function pathsMatchForLocation(explicitFile: string, locationFile: string): boolean {
  if (locationFile.length === 0) return true;
  const left = normalizeRepoRelativePath(explicitFile) ?? explicitFile;
  const right = normalizeRepoRelativePath(locationFile) ?? locationFile;
  return left.toLowerCase() === right.toLowerCase();
}

function stringOr(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

/**
 * Dedupe findings by `(file, line, cwe, message)` — the same identity
 * post-review.ts uses in `findingKey`. When two findings collide, keep
 * the one with the higher confidence; on ties, keep the first seen.
 */
export function dedupeFindings(findings: ReviewFinding[]): ReviewFinding[] {
  const byKey = new Map<string, ReviewFinding>();
  for (const finding of findings) {
    const key = `${finding.file}::${finding.line ?? ''}::${finding.cwe ?? ''}::${finding.message}`;
    const existing = byKey.get(key);
    if (existing === undefined || finding.confidence > existing.confidence) {
      byKey.set(key, finding);
    }
  }
  return Array.from(byKey.values());
}

/**
 * Filter findings to those with severity at or above `threshold`.
 *
 * Severity ordering: `critical > high > medium > low`. `'all'` includes
 * everything. Unknown thresholds fall back to `'low'` (backward-compatible
 * default — same as the existing pre-filter summary that listed all).
 */
export function filterBySeverity(
  findings: ReviewFinding[],
  threshold: SeverityLevel,
): ReviewFinding[] {
  if (threshold === 'all') return [...findings];
  if (!isSeverity(threshold)) return [...findings];

  const min = SEVERITY_RANK[threshold];
  return findings.filter((f) => SEVERITY_RANK[f.severity] >= min);
}

/**
 * Aggregate counts by severity. Useful for `findings_count_json` and the
 * step-summary table.
 */
export function countFindings(findings: ReviewFinding[]): FindingsCount {
  const counts: FindingsCount = { ...EMPTY_FINDINGS_COUNT };
  for (const f of findings) {
    counts[f.severity] += 1;
  }
  return counts;
}
