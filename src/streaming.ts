/**
 * Workflow command emitters for GitHub Actions.
 *
 * - `::group::Title\\n...\\n::endgroup::`         — collapsible log section.
 * - `::notice::text`                              — informational line.
 * - `::warning::text`                             — yellow warning (does not fail the step).
 * - `::error::text`                               — red error log line.
 * - `mask=...`, `add-mask=...`, `add-matcher=...` — workflow command directives.
 *
 * $GITHUB_OUTPUT is the modern way to set action outputs (deprecated command is
 * ::set-output::). When tests run outside a GH Actions runner, the file pointer
 * is absent; callers should guard for that case.
 *
 * v0.3.0 additive: `ActionSummary` now optionally carries PR-review style
 * `findingsCount`, `filteredFindings` (above threshold) and `status`. The
 * renderer adds rows/sections for these when present — the v0.2.1 format
 * is preserved when callers omit the new fields.
 */

import type {
  ReviewFinding,
  FindingsCount,
} from './output-formatter.js';
import type { StatusResult } from './status-check.js';

export function group(title: string, fn: () => void): void {
  console.log(`::group::${escape(title)}`);
  try {
    fn();
  } finally {
    console.log('::endgroup::');
  }
}

export function groupAsync(title: string, fn: () => Promise<void>): Promise<void> {
  console.log(`::group::${escape(title)}`);
  return fn().finally(() => {
    console.log('::endgroup::');
  });
}

export function notice(text: string): void {
  console.log(`::notice::${escape(text)}`);
}

export function warning(text: string): void {
  console.log(`::warning::${escape(text)}`);
}

export function error(text: string): void {
  console.log(`::error::${escape(text)}`);
}

export function writeOutput(name: string, value: string): void {
  const filePath = process.env.GITHUB_OUTPUT;
  if (!filePath) return;
  // $GITHUB_OUTPUT is line-oriented, so a newline or `=` in the *key* writes
  // another output. Stage ids come from the spec and reach this key, so the
  // writer is the boundary: `a\nstatus=failed` forged a real `status` output
  // (#697).
  if (/[\r\n=]/.test(name)) {
    throw new Error(`writeOutput: invalid output name '${JSON.stringify(name)}'`);
  }
  const raw = String(value ?? '');
  // $GITHUB_OUTPUT is not a workflow-command channel: it holds one key per
  // line, so a value with a newline in it needs the heredoc form — otherwise
  // the second line of an LLM answer arrives as a key of its own.
  //
  // The escaping this used to apply (`%` → `%25`, newline → `%0A`) belongs
  // to `::notice::` and friends, and it belongs to a different parser: the
  // consumer got one mangled line instead of the answer.
  if (!/[\r\n]/.test(raw)) {
    require('node:fs').appendFileSync(filePath, `${name}=${raw}\n`, 'utf8');
    return;
  }
  // A random delimiter, the way the runner's own toolkit writes one: the
  // value must not contain it, and a uuid makes that a non-issue.
  const delimiter = `ghadelimiter_${require('node:crypto').randomUUID()}`;
  require('node:fs').appendFileSync(filePath, `${name}<<${delimiter}\n${raw}\n${delimiter}\n`, 'utf8');
}

export function appendSummary(markdown: string): void {
  const filePath = process.env.GITHUB_STEP_SUMMARY;
  if (!filePath) return;
  require('node:fs').appendFileSync(filePath, markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf8');
}

export interface ActionSummary {
  pipelineName: string;
  provider: string;
  model: string;
  stageCount: number;
  totalMs: number;
  totalCostUsdc: number;
  /**
   * Modelled fallback estimate in USDC (stage-rate basis), reported outside
   * the priced total; omitted or 0 when fallback produced no estimate (#948).
   */
  fallbackEstimatedCostUsdc?: number;
  outputs: Record<string, string>;

  // ---- v0.3.0 ADDITIVE: PR-review style findings + status (optional) ----

  /** Aggregate counts by severity — empty object means no findings. */
  findingsCount?: FindingsCount;
  /**
   * Findings at or above the `severity_threshold` input. Caller computes
   * this (filterBySeverity) — `writeActionSummary` only renders it.
   * `undefined` or empty array → the "Findings above threshold" section
   * is omitted (no PR-review context for this run).
   */
  filteredFindings?: ReviewFinding[];
  /**
   * Pass/fail decision from `computeStatus` — drives the status badge row.
   * `undefined` → no badge rendered (e.g., non-review pipelines).
   */
  status?: StatusResult;
}

/**
 * Rich $GITHUB_STEP_SUMMARY for a finished pipeline: header table with
 * pipeline name, provider, model, cost, duration and stage count, followed
 * by one collapsible-friendly section per stage. Markdown is appended raw
 * (no workflow-command escaping — summaries render as Markdown).
 *
 * v0.3.0 ADDITIVE: when the caller passes `findingsCount` / `filteredFindings` /
 * `status`, two extra rows appear in the header table and an extra section
 * lists the filtered findings. Existing rows/sections are untouched.
 */
export function writeActionSummary(summary: ActionSummary): void {
  const lines: string[] = [
    `## agentsmarket pipeline-action — ${summary.pipelineName}`,
    '',
    '| Field | Value |',
    '| --- | --- |',
    `| Provider | \`${summary.provider}\` |`,
    `| Model | \`${summary.model}\` |`,
    `| Stages | ${summary.stageCount} |`,
    `| Wall-clock | ${summary.totalMs}ms |`,
    `| Est. cost (priced) | ~$${summary.totalCostUsdc.toFixed(6)} USDC |`,
  ];
  // The modelled estimate is reported apart from the priced total; show it
  // whenever fallback pricing produced one (#948).
  if (summary.fallbackEstimatedCostUsdc !== undefined && summary.fallbackEstimatedCostUsdc > 0) {
    lines.push(
      `| Modelled fallback estimate | ~$${summary.fallbackEstimatedCostUsdc.toFixed(6)} USDC (stage rate, not a provider charge) |`,
    );
  }

  // v0.3.0 ADDITIVE: status badge row (when caller computed one).
  if (summary.status !== undefined) {
    const badge = summary.status.status === 'passed' ? '✅ passed' : '❌ failed';
    const maxSev = summary.status.max_severity ?? '—';
    lines.push(
      `| Status | ${badge} · ${summary.status.failed_count} failing · max severity \`${maxSev}\` |`,
    );
  }

  // v0.3.0 ADDITIVE: findings count row (when caller passed counts).
  if (summary.findingsCount !== undefined) {
    const c = summary.findingsCount;
    const total = c.critical + c.high + c.medium + c.low;
    lines.push(
      `| Findings | ${total} total · 🔴 ${c.critical} critical · 🟠 ${c.high} high · 🟡 ${c.medium} medium · ⚪ ${c.low} low |`,
    );
  }

  for (const [id, val] of Object.entries(summary.outputs)) {
    lines.push('', `### ${humanizeStageId(id)}`, '', val.length > 0 ? val : '_skipped_');
  }

  // v0.3.0 ADDITIVE: findings-above-threshold section (PR-review UX).
  if (
    summary.filteredFindings !== undefined &&
    summary.filteredFindings.length > 0
  ) {
    lines.push('', '### Findings above threshold', '');
    for (const f of summary.filteredFindings) {
      const loc =
        f.line !== undefined ? `${f.file}:${f.line}` : f.file.length > 0 ? f.file : 'file-level';
      const cwe = f.cwe !== undefined ? ` (${f.cwe})` : '';
      lines.push(
        `- **${f.severity.toUpperCase()}** \`${loc}\`${cwe} — ${f.message} _(confidence ${f.confidence.toFixed(2)})_`,
      );
    }
  }

  appendSummary(lines.join('\n'));
}

function escape(text: string): string {
  return String(text ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');
}

/**
 * Title-case a snake_case stage id for the per-stage summary heading.
 * `profile_style` → `Profile Style`, `analyze_style` → `Analyze Style`.
 * Stage ids in our pipeline spec are snake_case by convention; the raw id
 * renders as `### profile_style` which is hard to scan in the Actions UI.
 * Pure cosmetic — never used as a key, only as a label.
 */
export function humanizeStageId(id: string): string {
  return id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
