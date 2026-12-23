/**
 * Webhook notifications — Slack / Discord / Teams incoming webhooks.
 *
 * Posts the run summary + findings to an external webhook URL after each
 * pipeline run completes. Pure additive: when `webhook_url` is empty the
 * runtime short-circuits with `{ status: 'skipped' }` and never touches
 * the network. Otherwise:
 *
 *   1. Resolve the payload format (slack | discord | teams | custom).
 *      `auto` matches the URL host: `hooks.slack.com` → slack,
 *      `discord.com/api/webhooks` → discord, `outlook.office.com/webhook`
 *      → teams, else → custom.
 *   2. Build the provider-specific payload (Block Kit / embeds /
 *      MessageCard). `custom` ships a minimal plain-JSON envelope so
 *      consumers can adapt their own handlers.
 *   3. POST with a 5-second `AbortController` timeout. Node 18+ builtin
 *      `fetch` — no external HTTP client.
 *
 * The action writes `webhook_status` to `$GITHUB_OUTPUT` so downstream
 * steps can branch on the outcome (`sent` | `skipped` | `failed`). The
 * webhook URL is a self-authenticated secret (Slack/Discord/Teams embed
 * the signing token in the URL path) — there is no separate `auth`
 * header and no extra API key to manage.
 */

import type { ReviewFinding, FindingsCount } from './output-formatter.js';
import type { WebhookFormat } from './inputs.js';

export type { WebhookFormat };

/** Aggregate run summary posted alongside the findings list. */
export interface RunSummary {
  /** `'passed' | 'failed'` — same value as the `status` action output. */
  status: string;
  /** Aggregate counts grouped by severity. */
  counts: FindingsCount;
  /** Highest severity seen across all findings, or `null` when none. */
  max_severity: ReviewFinding['severity'] | null;
  /** Wall-clock pipeline duration in milliseconds. */
  total_ms: number;
  /** Estimated API cost in USDC with 6 decimals (string, e.g. `"0.001234"`). */
  total_cost_usdc: string;
  /**
   * Modelled fallback estimate in USDC with 6 decimals, present only when
   * non-zero; kept separate from the priced `total_cost_usdc` (#948).
   */
  fallback_estimated_cost_usdc?: string;
}

/** Pull-request context embedded in every webhook payload (if available). */
export interface PullRequestContext {
  owner: string;
  repo: string;
  pull_number: number;
  /** PR HTML URL — `''` when the run is not associated with a PR. */
  url: string;
}

export interface NotifyOptions {
  url: string;
  format: WebhookFormat;
  findings: ReviewFinding[];
  summary: RunSummary;
  prContext: PullRequestContext;
}

export interface NotifyResult {
  status: 'sent' | 'skipped' | 'failed';
  http_status?: number;
  error?: string;
}

/** Per-request timeout (ms). Slack/Discord/Teams reply in <2s in practice. */
const FETCH_TIMEOUT_MS = 5_000;

/**
 * Detect the webhook format from the URL hostname. Returns `'custom'` for
 * any URL that does not match a known provider — callers can still POST a
 * plain JSON envelope in that case.
 */
export function detectFormatFromUrl(url: string): WebhookFormat {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return 'custom';
  }
  if (hostname === 'hooks.slack.com') return 'slack';
  if (hostname === 'discord.com' || hostname.endsWith('.discord.com')) {
    // Discord incoming webhooks live under `/api/webhooks/...` on the
    // canonical host. We accept any `discord.com` subdomain to be lenient
    // with custom webhook proxies (rare but observed).
    return 'discord';
  }
  if (hostname === 'outlook.office.com' || hostname === 'outlook.office365.com') {
    return 'teams';
  }
  return 'custom';
}

function fallbackEstimateSuffix(summary: RunSummary): string {
  return summary.fallback_estimated_cost_usdc
    ? ` + ~$${summary.fallback_estimated_cost_usdc} USDC modelled fallback estimate (stage rate)`
    : '';
}

/** Map of severity → Discord embed color (decimal RGB). */
const DISCORD_COLORS: Record<ReviewFinding['severity'], number> = {
  critical: 0xdc3545, // red
  high: 0xff8c00,     // orange
  medium: 0xffd700,   // yellow
  low: 0x36a2eb,      // blue
};

/** Slack emoji per severity — Slack mrkdwn tolerates shortcodes. */
const SEVERITY_EMOJI: Record<ReviewFinding['severity'], string> = {
  critical: ':rotating_light:',
  high: ':warning:',
  medium: ':large_orange_diamond:',
  low: ':information_source:',
};

/** Stringify a finding into a single mrkdwn / embed description line. */
function formatFindingLine(finding: ReviewFinding): string {
  const location = finding.line !== undefined && finding.line > 0
    ? `${finding.file}:${finding.line}`
    : finding.file;
  const cwe = finding.cwe ? ` \`${finding.cwe}\`` : '';
  const conf = ` (conf ${Math.round(finding.confidence * 100)}%)`;
  const msg = finding.message.length > 200
    ? `${finding.message.slice(0, 197)}...`
    : finding.message;
  return `\`${location}\`${cwe}${conf} — ${msg}`;
}

/**
 * Build a Slack Block Kit payload. Layout:
 *   - header block: pipeline status + counts
 *   - section block: PR context (when available)
 *   - divider
 *   - one section block per finding (capped at 10 — remaining count is
 *     summarised in a trailing context block)
 *
 * Reference: https://api.slack.com/block-kit
 */
export function buildSlackPayload(
  findings: ReviewFinding[],
  summary: RunSummary,
  prContext: PullRequestContext,
): Record<string, unknown> {
  const totalCount = summary.counts.critical + summary.counts.high +
    summary.counts.medium + summary.counts.low;
  const statusEmoji = summary.status === 'passed' ? ':white_check_mark:' : ':x:';
  const headerText = `${statusEmoji} pipeline *${summary.status}* — ${totalCount} finding${totalCount === 1 ? '' : 's'} (${summary.total_ms}ms, ~$${summary.total_cost_usdc} USDC${fallbackEstimateSuffix(summary)})`;

  const blocks: Array<Record<string, unknown>> = [
    {
      type: 'header',
      text: { type: 'plain_text', text: `pipeline-action — ${summary.status}` },
    },
    { type: 'section', text: { type: 'mrkdwn', text: headerText } },
  ];

  if (prContext.url && prContext.pull_number > 0) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*PR:* <${prContext.url}|${prContext.owner}/${prContext.repo}#${prContext.pull_number}>`,
      },
    });
  }

  blocks.push({ type: 'divider' });

  const visible = findings.slice(0, 10);
  for (const finding of visible) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `${SEVERITY_EMOJI[finding.severity]} *${finding.severity.toUpperCase()}* — ${formatFindingLine(finding)}`,
      },
    });
  }
  if (findings.length > visible.length) {
    blocks.push({
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `_+${findings.length - visible.length} more findings truncated_ — see \`findings_json\` output for the full list.`,
        },
      ],
    });
  }
  if (findings.length === 0) {
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: ':sparkles: No findings — clean run.' },
    });
  }

  return { text: headerText, blocks };
}

/**
 * Build a Discord webhook payload. Discord expects a top-level `content`
 * (fallback text) and an optional `embeds` array. We emit one embed with
 * a severity-coloured side-bar and one `description` line per finding.
 *
 * Reference: https://discord.com/developers/docs/resources/channel#embed-object
 */
export function buildDiscordPayload(
  findings: ReviewFinding[],
  summary: RunSummary,
  prContext: PullRequestContext,
): Record<string, unknown> {
  const totalCount = summary.counts.critical + summary.counts.high +
    summary.counts.medium + summary.counts.low;
  const dominant = pickDominantSeverity(summary);
  const color = dominant ? DISCORD_COLORS[dominant] : 0x2eb88a; // green = clean

  const title = `pipeline-action — ${summary.status}`;
  const descriptionLines: string[] = [
    `**${totalCount}** finding${totalCount === 1 ? '' : 's'} in ${summary.total_ms}ms (~$${summary.total_cost_usdc} USDC${fallbackEstimateSuffix(summary)})`,
  ];
  if (prContext.url && prContext.pull_number > 0) {
    descriptionLines.push(
      `PR: [${prContext.owner}/${prContext.repo}#${prContext.pull_number}](${prContext.url})`,
    );
  }
  if (findings.length > 0) {
    const visible = findings.slice(0, 10);
    for (const finding of visible) {
      descriptionLines.push(
        `${SEVERITY_EMOJI[finding.severity]} **${finding.severity}** — ${formatFindingLine(finding)}`,
      );
    }
    if (findings.length > visible.length) {
      descriptionLines.push(`_+${findings.length - visible.length} more truncated_`);
    }
  } else {
    descriptionLines.push('No findings — clean run.');
  }

  return {
    content: `pipeline-action: ${summary.status} (${totalCount} findings)`,
    embeds: [
      {
        title,
        description: descriptionLines.join('\n'),
        color,
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

/**
 * Build a Microsoft Teams MessageCard payload. Layout: a single card with
 * `summary` (notification fallback) + a list of `Section` facts + per-finding
 * `Section` blocks (capped at 10). MessageCard 1.2 is the actionable-messages
 * format supported by every Teams incoming-webhook connector.
 *
 * Reference: https://learn.microsoft.com/en-us/outlook/actionable-messages/message-card-reference
 */
export function buildTeamsPayload(
  findings: ReviewFinding[],
  summary: RunSummary,
  prContext: PullRequestContext,
): Record<string, unknown> {
  const totalCount = summary.counts.critical + summary.counts.high +
    summary.counts.medium + summary.counts.low;

  const sections: Array<Record<string, unknown>> = [
    {
      activityTitle: `pipeline-action — ${summary.status}`,
      facts: [
        { name: 'Status', value: summary.status },
        { name: 'Total findings', value: String(totalCount) },
        { name: 'Max severity', value: summary.max_severity ?? 'none' },
        { name: 'Duration', value: `${summary.total_ms} ms` },
        { name: 'Cost', value: `~$${summary.total_cost_usdc} USDC` },
        ...(summary.fallback_estimated_cost_usdc
          ? [
              {
                name: 'Modelled fallback estimate',
                value: `~$${summary.fallback_estimated_cost_usdc} USDC (stage rate)`,
              },
            ]
          : []),
        ...(prContext.pull_number > 0
          ? [{ name: 'PR', value: `${prContext.owner}/${prContext.repo}#${prContext.pull_number}` }]
          : []),
      ],
    },
  ];

  const visible = findings.slice(0, 10);
  for (const finding of visible) {
    sections.push({
      activityTitle: `${finding.severity.toUpperCase()} — ${finding.file}${finding.line !== undefined && finding.line > 0 ? `:${finding.line}` : ''}`,
      text: `${finding.message}${finding.cwe ? ` (${finding.cwe})` : ''}`,
    });
  }
  if (findings.length > visible.length) {
    sections.push({
      activityTitle: `${findings.length - visible.length} more findings`,
      text: 'See `findings_json` action output for the full list.',
    });
  }
  if (findings.length === 0) {
    sections.push({
      activityTitle: 'No findings',
      text: 'Clean run — no review comments generated.',
    });
  }

  return {
    '@type': 'MessageCard',
    '@context': 'https://schema.org/extensions',
    summary: `pipeline-action: ${summary.status} — ${totalCount} finding${totalCount === 1 ? '' : 's'}`,
    themeColor: summary.status === 'passed' ? '00FF00' : 'FF0000',
    sections,
  };
}

/** Minimal payload for unknown webhooks. Plain JSON envelope. */
export function buildCustomPayload(
  findings: ReviewFinding[],
  summary: RunSummary,
  prContext: PullRequestContext,
): Record<string, unknown> {
  return {
    source: 'agentsmarket/pipeline-action',
    summary,
    pr: prContext,
    findings,
  };
}

/** Pick the most severe non-zero severity for embed colour. */
function pickDominantSeverity(summary: RunSummary): ReviewFinding['severity'] | null {
  if (summary.counts.critical > 0) return 'critical';
  if (summary.counts.high > 0) return 'high';
  if (summary.counts.medium > 0) return 'medium';
  if (summary.counts.low > 0) return 'low';
  return null;
}

/**
 * POST a webhook notification. Returns synchronously after the network
 * round-trip; never throws — all failures are folded into the
 * `NotifyResult.status === 'failed'` branch.
 */
export async function notify(opts: NotifyOptions): Promise<NotifyResult> {
  if (!opts.url || opts.url.trim().length === 0) {
    return { status: 'skipped' };
  }

  let format: WebhookFormat;
  if (opts.format === 'auto') {
    format = detectFormatFromUrl(opts.url);
  } else {
    format = opts.format;
  }

  let body: Record<string, unknown>;
  switch (format) {
    case 'slack':
      body = buildSlackPayload(opts.findings, opts.summary, opts.prContext);
      break;
    case 'discord':
      body = buildDiscordPayload(opts.findings, opts.summary, opts.prContext);
      break;
    case 'teams':
      body = buildTeamsPayload(opts.findings, opts.summary, opts.prContext);
      break;
    case 'custom':
    default:
      body = buildCustomPayload(opts.findings, opts.summary, opts.prContext);
      break;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(opts.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        status: 'failed',
        http_status: res.status,
        error: `HTTP ${res.status} ${res.statusText}`.trim(),
      };
    }
    return { status: 'sent', http_status: res.status };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      status: 'failed',
      error: controller.signal.aborted ? `timeout after ${FETCH_TIMEOUT_MS}ms: ${msg}` : msg,
    };
  } finally {
    clearTimeout(timer);
  }
}
