/**
 * SARIF 2.1.0 output formatter for review findings.
 *
 * Goal: emit findings as a SARIF JSON document so consumer workflows can
 * upload it to GitHub Code Scanning via `github/codeql-action/upload-sarif@v3`
 * and surface review results in the PR's "Security" tab — same UX as CodeQL
 * / Snyk / Dependabot.
 *
 * Spec: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
 *
 * Design choices:
 *
 *   - **Inline minimal types** instead of pulling in `@types/sarif`. The
 *     SARIF schema is large (~200 fields per run) and most of them are
 *     optional. We only model the fields we actually emit — adding a real
 *     dependency just for type safety would inflate the bundle for no
 *     runtime benefit.
 *
 *   - **Single `tool.driver` block** per log — every finding is treated as
 *     produced by `agentsmarket/pipeline-action` itself. Reviewers can
 *     filter Code Scanning alerts by tool name (`tool.driver.name ==
 *     'agentsmarket-pipeline-action'`), which is the standard Code Scanning
 *     UX pattern (CodeQL / Snyk do the same).
 *
 *   - **`ruleId` = CWE when present** (the only stable cross-scanner
 *     identifier for review findings), otherwise a stable hash of
 *     `(file, line, message)` so re-runs on the same finding dedupe in
 *     Code Scanning's alerts view. The hash is deterministic and 16 chars
 *     long — short enough to fit Code Scanning's "Rule" column.
 *
 *   - **`partialFingerprints`** carry a stable per-finding hash (FNV-1a
 *     32-bit of `file|line|cwe|message`) so GitHub can dedupe alerts
 *     across runs. Code Scanning honours `partialFingerprints` /
 *     `fingerprints` for exactly this purpose.
 *
 *   - **Severity mapping** follows the GitHub Code Scanning guidance
 *     (https://docs.github.com/en/code-security/code-scanning/automatically-scanning-your-code-for-vulnerabilities-and-errors/about-code-scanning-alerts#about-severity-levels):
 *     `critical → error`, `high → error`, `medium → warning`, `low → note`.
 *     Anything else falls back to `note` so we never emit an invalid
 *     `level`.
 *
 *   - **`location` is required by Code Scanning** — a result without a
 *     `physicalLocation.artifactLocation.uri` is not displayed by GitHub Code
 *     Scanning, so findings whose `file` is empty are omitted from the SARIF
 *     results (#967). They stay in `findings_json` and the step summary.
 *
 *   - **`versionControlProvenance` carries `repo` + `commit_sha`** when
 *     the consumer passed them via the `context` parameter. Code Scanning
 *     needs these to anchor the alert to a commit and link the "View on
 *     GitHub" affordance. Optional — no field when `context` is empty.
 */

import type { ReviewFinding } from '../output-formatter.js';
import { ACTION_VERSION } from '../version.js';

/** Top-level SARIF 2.1.0 log object. */
export interface SarifLog {
  /** Schema URI — pinned to the SARIF 2.1.0 RTM schema. */
  $schema: 'https://schemastore.azurewebsites.net/schemas/json/sarif-2.1.0-rtm.5.json';
  /** SARIF version we emit. */
  version: '2.1.0';
  /** Ordered list of analysis runs. We always emit exactly one. */
  runs: SarifRun[];
}

/** Single analysis run — one per tool invocation. */
export interface SarifRun {
  /** The tool that produced the findings. */
  tool: {
    driver: SarifToolDriver;
  };
  /** Findings as SARIF results. */
  results: SarifResult[];
  /** Optional version-control provenance — Code Scanning uses this to
   *  attach the run to a commit + branch. Always omitted when the caller
   *  doesn't supply `context`. */
  versionControlProvenance?: SarifVersionControlProvenance[];
}

/** Tool driver — the analyzer identity Code Scanning displays in alerts. */
export interface SarifToolDriver {
  /** Stable, kebab-case tool name (Code Scanning key). */
  name: string;
  /** Semantic version of the tool — used by Code Scanning for "version" filter. */
  version: string;
  /** URI for the tool's homepage / docs. */
  informationUri?: string;
  /** Rules declared by this run — we emit one per unique `ruleId` so the
   *  Code Scanning "Rules" list is populated. Empty array when no findings
   *  (Code Scanning still accepts an empty rules array). */
  rules: SarifRule[];
}

/** A single rule — describes a category of finding (typically per CWE). */
export interface SarifRule {
  /** Stable identifier — typically the CWE id (`CWE-89`) or a synthetic
   *  hash when CWE is unknown. */
  id: string;
  /** Short human-readable name — fallback to `id` when no CWE. */
  name?: string;
  /** One-paragraph description shown in the Code Scanning alerts panel. */
  shortDescription?: { text: string };
  /** Full markdown help text. */
  fullDescription?: { text: string };
  /** Default severity (overridden per-result via `level`). */
  defaultConfiguration?: {
    level?: SarifLevel;
  };
}

/** SARIF `level` enum — maps to Code Scanning alert severity. */
export type SarifLevel = 'error' | 'warning' | 'note';

/** A single finding, rendered as a SARIF result. */
export interface SarifResult {
  /** Stable rule identifier — CWE or synthetic. */
  ruleId: string;
  /** Index into the `tool.driver.rules` array — Code Scanning prefers
   *  referencing rules by index when present. We always include both. */
  ruleIndex?: number;
  /** Severity level for Code Scanning's error/warning/note UX. */
  level: SarifLevel;
  /** Human-readable description of the issue (markdown-safe plain text). */
  message: { text: string };
  /** Where the issue was found. Every emitted result has a file location. */
  locations: SarifLocation[];
  /** Stable hash for Code Scanning dedup across runs. */
  partialFingerprints?: Record<string, string>;
  /** Extension fields — surfaces severity + confidence + recommendation
   *  so the Code Scanning alert carries the full review context. The literal
   *  file path (unencoded) is kept for consumers that need it (#853). */
  properties?: {
    severity: ReviewFinding['severity'];
    confidence: number;
    recommendation?: string;
    cwe?: string;
    file?: string;
  };
}

/** SARIF location — physical file + region. */
export interface SarifLocation {
  physicalLocation: {
    artifactLocation: {
      /** Percent-encoded repo-relative URI reference. */
      uri: string;
    };
    /** Region inside the artifact (1-based line). */
    region?: {
      startLine: number;
    };
  };
}

/** VCS provenance — tells Code Scanning which commit the run analyzed. */
export interface SarifVersionControlProvenance {
  repositoryUri: string;
  revisionId: string;
  branch?: string;
}

/** Context passed to {@link formatFindingsAsSarif}. */
export interface SarifContext {
  /** Repository in `owner/repo` form (e.g. `web3eco/blockchain`). */
  repo: string;
  /** Commit SHA the run analyzed. */
  commit_sha: string;
  /** Optional branch name (default: not emitted). */
  branch?: string;
  /** Tool name override — defaults to `agentsmarket-pipeline-action`. */
  tool_name?: string;
  /** Tool version override — defaults to `0.4.0`. */
  tool_version?: string;
  /** Information URI override — defaults to `https://agentsmarket.world`. */
  information_uri?: string;
}

/** Tool identity — single source of truth for `tool.driver`. */
const TOOL_NAME_DEFAULT = 'agentsmarket-pipeline-action';
const TOOL_VERSION_DEFAULT = ACTION_VERSION;
const TOOL_INFORMATION_URI_DEFAULT = 'https://agentsmarket.world';

/**
 * Severity → SARIF level mapping. Industry standard per GitHub Code Scanning:
 *   critical → error, high → error, medium → warning, low → note.
 * Unknown severities fall back to `note` (never emits an invalid level).
 */
export function severityToSarifLevel(
  severity: ReviewFinding['severity'],
): SarifLevel {
  switch (severity) {
    case 'critical':
      return 'error';
    case 'high':
      return 'error';
    case 'medium':
      return 'warning';
    case 'low':
      return 'note';
    default:
      return 'note';
  }
}

/**
 * Stable per-finding hash for SARIF dedup. Uses `file|line|cwe|message`
 * so the same finding on the same line with the same description dedupes
 * across runs (and is robust to CWE being absent). We use a short FNV-1a
 * 32-bit hash encoded as 8 hex chars — long enough to avoid collisions on
 * a single PR, short enough to fit Code Scanning's "Fingerprint" column.
 *
 * Pulled out so the test suite can assert determinism without snapshotting
 * the exact hex string (which would be brittle).
 */
export function findingFingerprint(finding: ReviewFinding): string {
  const key = [
    finding.file,
    finding.line !== undefined ? String(finding.line) : '',
    finding.cwe ?? '',
    finding.message,
  ].join('|');
  return fnv1a32Hex(key);
}

/**
 * Stable `ruleId` for a finding. Prefers the CWE (the only cross-scanner
 * identifier that Code Scanning recognizes); falls back to a synthetic
 * `REVIEW-<hash>` derived from the same key the fingerprint uses, so
 * re-runs of the same finding get the same rule and dedupe.
 */
export function findingRuleId(finding: ReviewFinding): string {
  if (finding.cwe !== undefined && finding.cwe.length > 0) {
    return finding.cwe;
  }
  return `REVIEW-${findingFingerprint(finding)}`;
}

/**
 * Format findings as a SARIF 2.1.0 log.
 *
 * Empty input produces a valid SARIF log with empty `results` + `rules`
 * arrays (Code Scanning accepts this — it's the "ran clean" case).
 */
export function formatFindingsAsSarif(
  findings: ReviewFinding[],
  context: SarifContext = { repo: '', commit_sha: '' },
): SarifLog {
  const rules: SarifRule[] = [];
  const ruleIdToIndex = new Map<string, number>();
  const results: SarifResult[] = [];

  for (const finding of findings) {
    // GitHub Code Scanning does not display a result without an artifact URI,
    // so fileless findings stay in findings_json instead of becoming
    // invisible alerts (#967).
    if (finding.file.length === 0) continue;
    const ruleId = findingRuleId(finding);
    let ruleIndex = ruleIdToIndex.get(ruleId);
    if (ruleIndex === undefined) {
      ruleIndex = rules.length;
      ruleIdToIndex.set(ruleId, ruleIndex);
      rules.push(buildRule(ruleId, finding));
    }

    results.push({
      ruleId,
      ruleIndex,
      level: severityToSarifLevel(finding.severity),
      message: { text: buildMessageText(finding) },
      locations: buildLocations(finding),
      partialFingerprints: {
        agentsmarketPipelineActionV1: findingFingerprint(finding),
      },
      properties: buildProperties(finding),
    });
  }

  const run: SarifRun = {
    tool: {
      driver: {
        name: context.tool_name ?? TOOL_NAME_DEFAULT,
        version: context.tool_version ?? TOOL_VERSION_DEFAULT,
        informationUri: context.information_uri ?? TOOL_INFORMATION_URI_DEFAULT,
        rules,
      },
    },
    results,
  };

  if (context.repo.length > 0 && context.commit_sha.length > 0) {
    const provenance: SarifVersionControlProvenance = {
      repositoryUri: `https://github.com/${context.repo}`,
      revisionId: context.commit_sha,
    };
    if (context.branch !== undefined && context.branch.length > 0) {
      provenance.branch = context.branch;
    }
    run.versionControlProvenance = [provenance];
  }

  return {
    $schema: 'https://schemastore.azurewebsites.net/schemas/json/sarif-2.1.0-rtm.5.json',
    version: '2.1.0',
    runs: [run],
  };
}

function buildRule(ruleId: string, finding: ReviewFinding): SarifRule {
  const isCwe = /^CWE-\d+$/.test(ruleId);
  const rule: SarifRule = {
    id: ruleId,
    name: isCwe ? ruleId : `Review finding ${ruleId.slice(0, 8)}`,
    shortDescription: { text: buildShortDescription(ruleId, finding) },
    fullDescription: { text: buildFullDescription(ruleId, finding) },
    defaultConfiguration: {
      level: severityToSarifLevel(finding.severity),
    },
  };
  return rule;
}

function buildShortDescription(ruleId: string, finding: ReviewFinding): string {
  if (ruleId === finding.cwe) {
    return finding.message.length > 0 ? finding.message : `${ruleId} finding`;
  }
  return finding.message.length > 0
    ? finding.message
    : `Review finding (severity: ${finding.severity})`;
}

function buildFullDescription(ruleId: string, finding: ReviewFinding): string {
  const parts: string[] = [];
  if (ruleId === finding.cwe) {
    parts.push(`**CWE:** ${finding.cwe}`);
    parts.push(`**Severity:** ${finding.severity}`);
    parts.push(`**Confidence:** ${finding.confidence.toFixed(2)}`);
    parts.push(`**Location:** ${finding.file}${finding.line !== undefined ? `:${finding.line}` : ''}`);
    if (finding.message.length > 0) {
      parts.push('', finding.message);
    }
    if (finding.recommendation !== undefined && finding.recommendation.length > 0) {
      parts.push('', `**Recommendation:** ${finding.recommendation}`);
    }
  } else {
    parts.push(`**Severity:** ${finding.severity}`);
    parts.push(`**Confidence:** ${finding.confidence.toFixed(2)}`);
    if (finding.message.length > 0) parts.push('', finding.message);
  }
  return parts.join('\n');
}

function buildMessageText(finding: ReviewFinding): string {
  const parts: string[] = [];
  if (finding.message.length > 0) parts.push(finding.message);
  if (finding.cwe !== undefined && finding.cwe.length > 0) {
    parts.push(`(CWE: ${finding.cwe})`);
  }
  if (finding.recommendation !== undefined && finding.recommendation.length > 0) {
    parts.push(`— Recommendation: ${finding.recommendation}`);
  }
  return parts.join(' ');
}

function buildLocations(finding: ReviewFinding): SarifLocation[] {
  const loc: SarifLocation = {
    physicalLocation: {
      // SARIF expects a URI reference; encode each path segment so spaces,
      // '#', '?', '%' and non-ASCII paths stay valid and anchor to the real
      // file (#853).
      artifactLocation: {
        uri: finding.file.split('/').map(encodeURIComponent).join('/'),
      },
    },
  };
  if (finding.line !== undefined && finding.line > 0) {
    loc.physicalLocation.region = { startLine: finding.line };
  }
  return [loc];
}

function buildProperties(
  finding: ReviewFinding,
): NonNullable<SarifResult['properties']> {
  const props: NonNullable<SarifResult['properties']> = {
    severity: finding.severity,
    confidence: finding.confidence,
    file: finding.file,
  };
  if (finding.recommendation !== undefined && finding.recommendation.length > 0) {
    props.recommendation = finding.recommendation;
  }
  if (finding.cwe !== undefined && finding.cwe.length > 0) {
    props.cwe = finding.cwe;
  }
  return props;
}

/**
 * FNV-1a 32-bit hash, encoded as 8 lowercase hex chars. Deterministic
 * across runs (no random salt), no crypto dependency. Used for stable
 * synthetic rule IDs and dedup fingerprints.
 */
function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}