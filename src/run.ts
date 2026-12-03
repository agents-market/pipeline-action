/**
 * Action run lifecycle: load + validate pipeline, resolve env vars, invoke
 * runPipelineV2 with stage hooks (each stage becomes a GH log group), then
 * write outputs:
 *   - result_json   — JSON.stringify of stage outputs
 *   - total_ms      — wall-clock duration
 *   - total_cost_usdc — USDC with 6 decimals
 *   - cost_usdc     — v0.3.2: machine-readable USDC cost (same value as total_cost_usdc;
 *                     the new name standardizes on the convention used by the MiniMax
 *                     x402 micropayment pipeline).
 *   - timing_json   — v0.3.2: per-stage wall-clock (validate / fetch_source /
 *                     run_pipeline / format_output), JSON object of integer ms.
 *   - findings_sarif — v0.4.0: SARIF 2.1.0 JSON for findings (only emitted when
 *                     `output_format='sarif'`); upload to GitHub Code Scanning
 *                     via `github/codeql-action/upload-sarif@v3`.
 *   - stage_count   — number of stages in spec
 *   - webhook_status — v0.3.4: sent | skipped | failed (after notify()).
 * Per-stage:
 *   - stage_<id>_ms
 *   - stage_<id>_output
 *
 * Exit codes:
 *   0 — success (skipped stages OK; no failures)
 *   1 — pipeline validation/runtime error
 */

import {
  runPipelineV2,
  loadPipelineYaml,
  expandPipelineText,
  normalizeShellStage,
  applyInputDefaults,
  type InputSpec,
  type PipelineStageLike,
  type StageExecutorDeps,
  type RunPipelineOptions,
  type RunPipelineResult,
} from '@agentsmarket/pipeline-runtime';

import {
  group,
  notice,
  error,
  writeOutput,
  writeActionSummary,
} from './streaming.js';
import type { ActionParams } from './action-params.js';
import { PROVIDER_ENV_VARS, resolveApiKeyForProvider } from './inputs.js';
import { withRetry } from './retry.js';
import { getCachedPipelineSource } from './source-cache.js';
import {
  formatFindings,
  formatFindingsWithStats,
  filterBySeverity,
  countFindings,
  readSeverityThresholdFromEnv,
} from './output-formatter.js';
import {
  computeStatus,
  readFailOnFromEnv,
} from './status-check.js';
import { computeCostInUsdc, CONTEXT_MODE_MULTIPLIERS } from './cost.js';
import { decideExecutionMode, resolveServerSlug, checkShellConsent } from './execution-mode.js';
import { runOnMarketplace } from './server-run.js';
import { Timings } from './timing.js';
import { FallbackProvider } from './fallback.js';
import { notify, type PullRequestContext } from './notifier.js';
import { formatFindingsAsSarif } from './formatters/sarif.js';
import { ACTION_VERSION } from './version.js';

export { ACTION_VERSION };

interface RawStageSpec {
  id: string;
  model?: string;
  system?: string;
  prompt?: string;
  uses?: string | string[];
  input?: unknown;
  output_format?: 'text' | 'structured_json' | 'code' | 'markdown';
  fields?: string[];
  mcp_servers?: string[];
  mcp_tools?: string[];
  working_dir?: string;
  provider?: string;
  shell?: unknown;
}

interface RawPipelineSpec {
  name?: string;
  version?: string;
  defaults?: unknown;
  /** The declared inputs of the spec — their defaults are merged below. */
  inputs?: InputSpec;
  stages: RawStageSpec[];
}

export async function run(args: {
  params: ActionParams;
  deps: StageExecutorDeps;
}): Promise<number> {
  const { params, deps } = args;
  const inputs = params.inputs;

  // v0.3.2 — per-stage wall-clock accumulator. Survives the whole run() so
  // every stage can call start()/end() and the final `timing_json` output
  // captures the full pipeline lifecycle. Stages never started default to
  // 0 in the JSON output, so partial instrumentation stays schema-stable.
  const timings = new Timings();

  timings.start('fetch_source');
  // Source cache (v0.3.0): when the pipeline came from a file, warm the
  // per-job cache so re-runs within the same GH Actions job (matrix
  // builds, multiple steps) skip the disk read. The fetcher returns the
  // already-loaded content — no extra disk hit on a cold cache.
  if (params.resolved_from === 'file' && inputs.pipeline_file) {
    const cached = await getCachedPipelineSource(
      inputs.pipeline_file,
      async () => params.pipeline_spec,
    );
    notice(
      cached.cacheHit
        ? `↻ pipeline source cache hit: ${inputs.pipeline_file}`
        : `↓ pipeline source cache populated: ${inputs.pipeline_file} (${cached.size} bytes)`,
    );
  }
  timings.end('fetch_source');

  timings.start('validate');
  let resolvedSpec: string;
  try {
    resolvedSpec = expandPipelineText(params.pipeline_spec, buildPipelineEnv(inputs));
  } catch (e) {
    timings.end('validate');
    error(`✗ ${(e as Error).message}`);
    return 1;
  }

  let loaded: unknown;
  try {
    loaded = loadPipelineYaml(resolvedSpec);
  } catch (e) {
    timings.end('validate');
    error(`✗ Invalid pipeline YAML (after env-var expansion): ${(e as Error).message}`);
    return 1;
  }

  const spec = loaded as RawPipelineSpec | null;
  if (!spec || !Array.isArray(spec.stages)) {
    timings.end('validate');
    error('✗ Spec top-level must be an object with a `stages` array.');
    return 1;
  }
  timings.end('validate');

  const stageCount = spec.stages.length;
  const pipelineName = spec.name ?? 'unnamed';
  const providerTag = `[provider=${inputs.provider} model=${inputs.model} context=${inputs.context_mode}]`;
  notice(`▶ pipeline-action v${ACTION_VERSION} — ${pipelineName} (${stageCount} stage${stageCount === 1 ? '' : 's'}) ${providerTag}`);

  // The stage goes to the runtime WHOLE. The copy used to be a whitelist of
  // fourteen fields, and everything it did not name was dropped: the
  // `output_schema` (so the schema was never checked on the runner, while
  // the marketplace checked it), `output_retry`, `when`, `loop`, `retry`,
  // `maxTokens`, `model_params`, `depends_on`, `inputs`. A local run was
  // therefore a different, laxer pipeline than the paid one — green here,
  // OUTPUT_VALIDATION_FAILED there.
  const stagesForRuntime: PipelineStageLike[] = (spec.stages as unknown as PipelineStageLike[]).map((s) => ({
    ...s,
  }));

  const startedAt = Date.now();
  let result!: RunPipelineResult;

  // Who pays decides who runs. Until now the answer was always "this runner",
  // which meant a workflow that installed a marketplace pipeline never called the
  // invoke route and the pipeline's author was paid nothing.
  const marketplaceKey = inputs.agent_key;
  const providerKey = resolveApiKeyForProvider(inputs.api_key, inputs.primary_provider);
  const mode = decideExecutionMode({
    marketplaceKey,
    providerKey,
    mock: inputs.mock,
  });

  if (mode.mode === null) {
    timings.end('validate');
    error(`✗ ${mode.error}`);
    return 1;
  }
  notice(`  execution: ${mode.mode} — ${mode.reason}`);

  // A `shell:` stage runs an author-chosen command on this runner. Consent is
  // the buyer's, checked before anything executes, and never available on the
  // marketplace path where the server is the host.
  const shellConsent = checkShellConsent({
    mode: mode.mode,
    pipelineName,
    allowShell: inputs.allow_shell,
    stages: spec.stages,
    normalizeShell: normalizeShellStage,
  });
  if ('error' in shellConsent) {
    error(`✗ ${shellConsent.error}`);
    return 1;
  }

  // ---- Stage 3/4: run_pipeline ----
  timings.start('run_pipeline');
  if (mode.mode === 'server') {
    const target = resolveServerSlug(inputs.pipeline, spec.name);
    if ('error' in target) {
      timings.end('run_pipeline');
      error(`✗ ${target.error}`);
      return 1;
    }
    try {
      const run = await runOnMarketplace({
        slug: target.slug,
        inputs: params.pipeline_inputs,
        privateKey: marketplaceKey!,
        notice,
      });
      notice(`  run_id ${run.runId ?? '?'} · charged $${(run.totalCostMicroUsdc / 1e6).toFixed(6)}`);
      // The local path emits these from the stage hook. Server runs have no hook,
      // and a consumer reading `stage_<id>_output` would silently get nothing.
      for (const stage of run.stageTimings) {
        writeOutput(`stage_${stage.id}_ms`, String(stage.ms));
        if (run.outputs[stage.id] !== undefined) {
          writeOutput(`stage_${stage.id}_output`, String(run.outputs[stage.id]));
        }
        notice(`✓ stage ${stage.id} completed in ${stage.ms}ms`);
      }
      result = {
        outputs: run.outputs as Record<string, string>,
        stageTimings: run.stageTimings.map(s => ({
          id: s.id, ms: s.ms, costMicroUsdc: s.costMicroUsdc, model: s.model,
        })),
        totalCostMicroUsdc: run.totalCostMicroUsdc,
      };
    } catch (e) {
      timings.end('run_pipeline');
      error(`✗ marketplace run failed: ${(e as Error).message}`);
      return 1;
    }
    timings.end('run_pipeline');
  } else {
  // The declared defaults of the spec's inputs, for the inputs the consumer
  // did not pass. Without this merge a stage reading `provider: ${input.provider}`
  // got the LITERAL text and died with "Provider '${input.provider}' is not
  // registered" — the rollback that killed the review of every consumer with
  // one secret. The CLI and the server merge the same way (one helper, in
  // pipeline-runtime), and the marketplace path is left alone: there the
  // server merges.
  const pipelineInputs = applyInputDefaults(params.pipeline_inputs, spec.inputs);
  try {
    result = await withRetry(
      () =>
        runPipelineV2({
          spec: { stages: stagesForRuntime },
          inputs: pipelineInputs,
          deps,
          hooks: {
            onStageStart: (stageId: string) => {
              group(`▶ stage: ${stageId}`, () => {
                notice(`started at ${new Date().toISOString()}`);
              });
            },
            onStageComplete: (stageId: string, ms: number, output: string) => {
              writeOutput(`stage_${stageId}_ms`, String(ms));
              writeOutput(`stage_${stageId}_output`, output);
              notice(`✓ stage ${stageId} completed in ${ms}ms (${output.length} chars)`);
            },
          },
        } satisfies RunPipelineOptions),
      {
        maxRetries: 3,
        baseDelayMs: 1000,
        maxDelayMs: 30_000,
        jitter: true,
        onRetry: (info) => {
          notice(
            `↻ retry ${info.attempt + 1}/${info.maxRetries} after ${info.delayMs}ms ` +
              `(${info.errorName}: ${info.errorMessage})`,
          );
        },
      },
    );
  } catch (e) {
    timings.end('run_pipeline');
    error(`✗ pipeline failed ${providerTag}: ${(e as Error).message}`);
    return 1;
  }
  timings.end('run_pipeline');
  }

  const totalMs = Date.now() - startedAt;

  // v0.4.0 — when fallback fires, the runtime prices against the stage's
  // declared model while actual tokens came from the fallback provider.
  // Trust the wrapper's accumulators over `result.totalCostMicroUsdc`.
  // In server mode there is no local provider and no fallback: the marketplace
  // picked the model. Reading the local wrapper would report zeros.
  const fallback = mode.mode === 'server' || !(deps.provider instanceof FallbackProvider)
    ? null
    : deps.provider;
  const providerUsed = fallback ? (fallback.lastProviderUsed ?? 'primary') : 'primary';
  const costPrimaryMicroUsdc = fallback ? fallback.cost_primary_micro_usdc : 0;
  const costFallbackMicroUsdc = fallback ? fallback.cost_fallback_micro_usdc : 0;
  const primaryErrorMessage = fallback?.lastPrimaryError?.message ?? '';

  const fallbackActiveMicro = costPrimaryMicroUsdc + costFallbackMicroUsdc;
  const effectiveTotalMicroUsdc =
    fallback !== null && (fallback.callCount > 0 || fallbackActiveMicro > 0)
      ? fallbackActiveMicro
      : result.totalCostMicroUsdc;

  // v0.3.2 — cost computation via the extracted pure function. The
  // multiplier is the documented 1x/3x/10x/100x from CONTEXT_MODE_MULTIPLIERS;
  // currently a no-op at 1.0 because the runtime already accounts for
  // context fetching. Threaded through for forward compatibility.
  // The context multiplier prices the extra tokens this action asks the model to
  // read on a local run. On the marketplace path the server already billed the
  // real tokens and took the real tokens; multiplying a settled invoice by 3 or
  // 100 would report a cost nobody was charged. 1x here means "what the server
  // charged", which is the truth on that path.
  const costMultiplier = mode.mode === 'server'
    ? 1
    : CONTEXT_MODE_MULTIPLIERS[inputs.context_mode];
  const totalCostUsdc = computeCostInUsdc(effectiveTotalMicroUsdc, costMultiplier);
  // ---- Stage 4/4: format_output ----
  timings.start('format_output');
  const { findings, stats: formatStats } = formatFindingsWithStats(result.outputs);
  const severityThreshold = readSeverityThresholdFromEnv();
  const filteredFindings = filterBySeverity(findings, severityThreshold);
  const findingsCount = countFindings(findings);
  const failOn = readFailOnFromEnv();
  const statusResult = computeStatus(findings, failOn);

  writeOutput('findings_json', JSON.stringify(findings));
  writeOutput('summary_only_findings_json', JSON.stringify(filteredFindings));
  writeOutput('findings_count_json', JSON.stringify(findingsCount));
  writeOutput('findings_skipped_no_metadata', String(formatStats.no_file));
  if (formatStats.no_file > 0) {
    notice(
      `⚠ ${formatStats.no_file} finding(s) dropped: no real \`file\` field ` +
        '(LLM emitted region/line_range instead of file/line). Update the ' +
        'stage prompt to require `"file": "<exact filename>"` so downstream ' +
        'steps (inline comments, SARIF) can locate the issue. See TASKS row 113.',
    );
  }
  writeOutput('status', statusResult.status);
  writeOutput('failed_count', String(statusResult.failed_count));
  writeOutput('max_severity', statusResult.max_severity ?? '');

  // v0.4.0 — optional SARIF output (TASKS row 106). Additive: the summary
  // outputs above ALWAYS fire regardless of `output_format`, so v0.3.x
  // consumers see no change unless they opt in. SARIF is built from the
  // same `findings` array as `findings_json` to guarantee consistency.
  if (inputs.output_format === 'sarif') {
    const sarifContext = buildSarifContext();
    const sarifLog = formatFindingsAsSarif(findings, sarifContext);
    writeOutput('findings_sarif', JSON.stringify(sarifLog));
  }

  writeActionSummary({
    pipelineName,
    provider: inputs.provider,
    model: inputs.model,
    stageCount,
    totalMs,
    totalCostUsdc,
    outputs: result.outputs,
    findingsCount,
    filteredFindings,
    status: statusResult,
  });

  writeOutput('result_json', JSON.stringify(result.outputs));
  writeOutput('total_ms', String(totalMs));
  writeOutput('total_cost_usdc', totalCostUsdc.toFixed(6));
  writeOutput('stage_count', String(stageCount));

  // v0.3.2 — machine-readable outputs for dashboards / billing / runaway-PR detection.
  // `cost_usdc` matches the value of `total_cost_usdc` (kept for back-compat); the new
  // name standardizes on the convention used by the MiniMax x402 micropayment pipeline.
  writeOutput('cost_usdc', totalCostUsdc.toFixed(6));
  writeOutput('timing_json', timings.toJSONString());
  timings.end('format_output');

  // v0.4.0 — provider-fallback observability. Always written so the consumer
  // can read `provider_used='primary'` regardless of whether the fallback
  // wrapper was active or skipped.
  writeOutput('provider_used', providerUsed);
  writeOutput('cost_primary_usdc', (costPrimaryMicroUsdc / 1_000_000).toFixed(6));
  writeOutput('cost_fallback_usdc', (costFallbackMicroUsdc / 1_000_000).toFixed(6));
  writeOutput('provider_primary_error', primaryErrorMessage);
  if (fallback && fallback.fallbackCallCount > 0) {
    notice(
      `↻ provider fallback fired ${fallback.fallbackCallCount}/${fallback.callCount} ` +
        `calls (primary → fallback due to '${fallback.fallbackOnError}' error class)`,
    );
  }
  // v0.3.2 — bonus auto-suggestion per TASKS row 110: if the LLM call itself
  // dominates the wall-clock and the user picked an expensive context mode,
  // suggest a cheaper mode for the next run. Skipped when run_pipeline_ms
  // is missing (stage never recorded) or the mode is already `diff`.
  const runPipelineMs = timings.toJSON().run_pipeline_ms;
  if (runPipelineMs > 5000 && inputs.context_mode !== 'diff') {
    notice(
      `⚡ run_pipeline_ms=${runPipelineMs} > 5000 with context_mode='${inputs.context_mode}' ` +
        `— consider 'diff' (1x cost) for faster iterations.`,
    );
  }

  // v0.3.4 — webhook notification (Slack / Discord / Teams). Failures are
  // non-fatal: the pipeline result is unaffected, `webhook_status` output
  // captures the outcome (`sent` / `skipped` / `failed`).
  const prContext = readPullRequestContextFromEnv();
  const webhookResult = await notify({
    url: inputs.webhook_url ?? '',
    format: inputs.webhook_format,
    findings,
    summary: {
      status: statusResult.status,
      counts: findingsCount,
      max_severity: statusResult.max_severity ?? null,
      total_ms: totalMs,
      total_cost_usdc: totalCostUsdc.toFixed(6),
    },
    prContext,
  });
  writeOutput('webhook_status', webhookResult.status);
  if (webhookResult.status === 'failed') {
    const detail = webhookResult.http_status !== undefined
      ? `HTTP ${webhookResult.http_status} — ${webhookResult.error ?? 'unknown error'}`
      : (webhookResult.error ?? 'unknown error');
    notice(`⚠ webhook notification failed: ${detail}`);
  } else if (webhookResult.status === 'sent') {
    notice(`✓ webhook notification sent (HTTP ${webhookResult.http_status ?? '?'})`);
  }

  notice(`✓ pipeline complete: ${stageCount} stages, ${totalMs}ms, ~$${totalCostUsdc.toFixed(6)} USDC`);
  return 0;
}

function buildPipelineEnv(inputs: import('./inputs.js').ActionInputs): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (inputs.api_key) env[PROVIDER_ENV_VARS[inputs.provider]] = inputs.api_key;
  env.AGENTSMARKET_PROVIDER = inputs.provider;
  env.AGENTSMARKET_DEFAULT_MODEL = inputs.model;
  if (inputs.mock) env.AGENTSMARKET_MOCK = 'true';
  return env;
}

/**
 * Resolve the PR context from GitHub Actions env vars + the event payload
 * on disk (`$GITHUB_EVENT_PATH`). Returns empty fields when the run is
 * not associated with a pull_request event — webhook payloads gracefully
 * omit the PR section in that case.
 */
function readPullRequestContextFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): PullRequestContext {
  const repository = env['GITHUB_REPOSITORY'] ?? '';
  const [owner, repo] = repository.split('/');

  const eventPath = env['GITHUB_EVENT_PATH'];
  if (!eventPath) {
    return { owner: owner ?? '', repo: repo ?? '', pull_number: 0, url: '' };
  }

  try {
    const fs = require('node:fs') as typeof import('node:fs');
    const raw = fs.readFileSync(eventPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const eventName = env['GITHUB_EVENT_NAME'] ?? '';
    if (eventName !== 'pull_request') {
      return { owner: owner ?? '', repo: repo ?? '', pull_number: 0, url: '' };
    }
    const pr = parsed['pull_request'] as Record<string, unknown> | undefined;
    if (pr === undefined || pr === null) {
      return { owner: owner ?? '', repo: repo ?? '', pull_number: 0, url: '' };
    }
    const url = typeof pr['html_url'] === 'string' ? pr['html_url'] : '';
    const numberRaw = pr['number'];
    const pullNumber = typeof numberRaw === 'number' && Number.isFinite(numberRaw)
      ? Math.trunc(numberRaw)
      : 0;
    return {
      owner: owner ?? '',
      repo: repo ?? '',
      pull_number: pullNumber,
      url,
    };
  } catch {
    return { owner: owner ?? '', repo: repo ?? '', pull_number: 0, url: '' };
  }
}

/**
 * Resolve repo + commit_sha + branch from the GitHub Actions runtime env
 * so the SARIF `versionControlProvenance` block is populated when the run
 * is invoked from a `pull_request` event. Empty strings fall through and
 * `formatFindingsAsSarif` skips the provenance block — Code Scanning still
 * accepts SARIF without provenance, but anchors to a commit when present.
 */
function buildSarifContext(): import('./formatters/sarif.js').SarifContext {
  const repo = process.env['GITHUB_REPOSITORY'] ?? '';
  const commitSha = process.env['GITHUB_SHA'] ?? process.env['COMMIT_SHA'] ?? '';
  const ref = process.env['GITHUB_REF'] ?? '';
  const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : '';
  return { repo, commit_sha: commitSha, ...(branch.length > 0 ? { branch } : {}) };
}
