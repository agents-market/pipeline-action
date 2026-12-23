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
  MissingEnvVarError,
  normalizeShellStage,
  normalizePipelineLimits,
  applyInputDefaults,
  validateInputs,
  formatInputErrors,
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
import { computeCostInUsdc } from './cost.js';
import {
  resolveExecutionMode,
  resolveServerSlug,
  checkShellConsent,
  type ExecutionMode,
} from './execution-mode.js';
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
  defaults?: { model?: string };
  /** The spec's ceilings (§7) — enforced by the runtime, never by us. */
  limits?: unknown;
  /** The declared inputs of the spec — their defaults are merged below. */
  inputs?: InputSpec;
  stages: RawStageSpec[];
}

/**
 * The cost/provider outputs, pinned to action.yml.
 *
 * `totalMicroUsdc` is the run's priced total and only maps to the primary
 * bucket when no fallback wrapper is installed or in server mode. With a
 * wrapper the buckets come from its accumulators (#942): the estimate is a
 * modelled figure for unpriced fallback calls, reported apart from the priced
 * total (#943). With no wrapper the whole cost is primary, because that is what
 * the manifest tells a consumer reconciling `cost_primary_usdc +
 * cost_fallback_usdc` against `total_cost_usdc` (it used to write 0 there, on
 * every server and no-fallback run).
 */
export function describeRunCost(
  fallback: FallbackProvider | null,
  totalMicroUsdc: number,
  mode: ExecutionMode = 'local',
): {
  providerUsed: string;
  primaryMicroUsdc: number;
  fallbackMicroUsdc: number;
  fallbackEstimatedMicroUsdc: number;
} {
  // Server mode has no local provider: the marketplace ran and charged the
  // buyer, so labeling it `primary` attributed the spend to a model provider
  // that never made a call (#796). The charge lives in the primary bucket so
  // the priced outputs equal the total.
  if (mode === 'server') {
    return {
      providerUsed: 'marketplace',
      primaryMicroUsdc: totalMicroUsdc,
      fallbackMicroUsdc: 0,
      fallbackEstimatedMicroUsdc: 0,
    };
  }
  if (!fallback) {
    return {
      providerUsed: 'primary',
      primaryMicroUsdc: totalMicroUsdc,
      fallbackMicroUsdc: 0,
      fallbackEstimatedMicroUsdc: 0,
    };
  }
  // Read the wrapper's own accumulators instead of deriving an estimate from
  // the total: any excess of a caller-supplied total over priced spend is not
  // a model-priced figure (#942). The estimate stays out of total_cost_usdc
  // because it is modelled at the stage's resolved model rate for runtime
  // parity, not a charge the fallback provider billed (#943, #949).
  return {
    // provider_used names who served the last call, not how the cost split
    // turned out (#670, #827); a cheap or unpriced fallback is still fallback.
    providerUsed: fallback.lastProviderUsed ?? 'primary',
    primaryMicroUsdc: fallback.cost_primary_micro_usdc,
    fallbackMicroUsdc: fallback.cost_fallback_micro_usdc,
    fallbackEstimatedMicroUsdc: fallback.cost_fallback_estimated_micro_usdc,
  };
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
  // The spec is read exactly once, in resolvePipelineSource. The old per-job
  // cache read the file, then replaced that fresh text with a cached copy
  // whose only invalidation was mtime+size — a spec could be swapped for an
  // older one mid-job with no log line (#644). The `fetch_source` timing is
  // kept so `timing_json` keeps its keys.
  const rawSpec = params.pipeline_spec;
  timings.end('fetch_source');

  timings.start('validate');
  let loaded: unknown;
  try {
    // One expansion pass against the filtered env passed with the inputs. A
    // second pass defaulted to process.env and let a `$$`-escaped secret
    // through (#750, #751); the first pass must use the parsed env too (#884).
    loaded = loadPipelineYaml(rawSpec, buildPipelineExpansionEnv(inputs, params.env));
  } catch (e) {
    timings.end('validate');
    error(
      e instanceof MissingEnvVarError
        ? `✗ ${e.message}`
        : `✗ Invalid pipeline YAML (after env-var expansion): ${(e as Error).message}`,
    );
    return 1;
  }

  const spec = loaded as RawPipelineSpec | null;
  if (!spec || !Array.isArray(spec.stages)) {
    timings.end('validate');
    error('✗ Spec top-level must be an object with a `stages` array.');
    return 1;
  }
  timings.end('validate');

  let stageCount = spec.stages.length;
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
  const mode = resolveExecutionMode(inputs);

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
  // The declared defaults of the spec's inputs, for the inputs the consumer
  // did not pass. Without this merge a stage reading `provider: ${input.provider}`
  // got the LITERAL text and died with "Provider '${input.provider}' is not
  // registered" — the rollback that killed the review of every consumer with
  // one secret. The CLI and the server merge the same way (one helper, in
  // pipeline-runtime), and the marketplace path is left alone: there the
  // server merges and validates.
  let pipelineInputs: Record<string, unknown> = params.pipeline_inputs;
  if (mode.mode !== 'server') {
    pipelineInputs = applyInputDefaults(params.pipeline_inputs, spec.inputs);
    const inputErrors = validateInputs(spec.inputs, pipelineInputs);
    if (inputErrors.length > 0) {
      error(
        `✗ Pipeline '${pipelineName}' requires inputs that were not provided:\n` +
          formatInputErrors(inputErrors, spec.inputs),
      );
      return 1;
    }
  }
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
      // Provenance entries without an id have no addressable output key; skip
      // them instead of collapsing several onto one key (#767).
      const namedStages = run.stageTimings.filter((s) => s.id.length > 0);
      const unnamedCount = run.stageTimings.length - namedStages.length;
      if (unnamedCount > 0) {
        notice(`⚠ ${unnamedCount} provenance stage(s) had no id; their entries were skipped`);
      }
      const stageById = new Map<string, (typeof namedStages)[number]>();
      for (const stage of namedStages) stageById.set(stage.id, stage);
      const covered = new Set(stageById.keys());
      const uncoveredOutputIds = Object.keys(run.outputs).filter((id) => !covered.has(id));
      // A pinned marketplace version can differ from the local YAML; provenance
      // is the source of truth for what ran (#739). When an older server omits
      // it, the outputs map is the only record: count its keys and emit their
      // outputs, but no fabricated per-stage timings (#760, #766). Presence is
      // tracked separately from naming so unnamed entries are not called "omitted" (#773);
      // outputs not covered by named provenance still count and emit (#779);
      // duplicate provenance ids count and emit once (#785).
      stageCount = covered.size + uncoveredOutputIds.length;
      if (run.stageTimings.length === 0) {
        notice('⚠ marketplace response omitted stage provenance; per-stage timings are unavailable');
      }
      notice(`  run_id ${run.runId ?? '?'} · charged $${(run.totalCostMicroUsdc / 1e6).toFixed(6)}`);
      // The local path emits these from the stage hook. Server runs have no hook,
      // and a consumer reading `stage_<id>_output` would silently get nothing.
      for (const stage of stageById.values()) {
        const key = stageOutputKey(stage.id);
        writeOutput(`${key}_ms`, String(stage.ms));
        if (run.outputs[stage.id] !== undefined) {
          writeOutput(`${key}_output`, String(run.outputs[stage.id]));
        }
        notice(`✓ stage ${stage.id} completed in ${stage.ms}ms`);
      }
      for (const id of uncoveredOutputIds) {
        writeOutput(`${stageOutputKey(id)}_output`, String(run.outputs[id]));
      }
      result = {
        outputs: run.outputs as Record<string, string>,
        stageTimings: [...stageById.values()].map(s => ({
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
  // The spec's ceilings (§7) are the runtime's job; dropping them made a
  // local run laxer than the paid one, which the server enforces.
  const limits = normalizePipelineLimits(spec.limits);
  try {
    // The runtime already retries a transient stage failure (3 attempts,
    // 429/503). An action-level retry around the whole pipeline would re-run
    // and re-bill every stage that already succeeded, and re-write their
    // $GITHUB_OUTPUT keys — so there is none. A failure past the runtime's
    // retries is reported as it is.
    result = await runPipelineV2({
      spec: {
        name: spec.name,
        version: spec.version ?? '0.0.0',
        defaults: spec.defaults,
        stages: stagesForRuntime,
        ...(limits ? { limits } : {}),
      },
      inputs: pipelineInputs,
      deps,
      hooks: {
        onStageStart: (stageId: string) => {
          group(`▶ stage: ${stageId}`, () => {
            notice(`started at ${new Date().toISOString()}`);
          });
        },
        onStageComplete: (stageId: string, ms: number, output: string) => {
          const key = stageOutputKey(stageId);
          writeOutput(`${key}_ms`, String(ms));
          writeOutput(`${key}_output`, output);
          notice(`✓ stage ${stageId} completed in ${ms}ms (${output.length} chars)`);
        },
      },
    } satisfies RunPipelineOptions);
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
  // In server mode there is no local provider and no fallback: the marketplace
  // picked the model. Reading the local wrapper would report zeros.
  const fallback = mode.mode === 'server' || !(deps.provider instanceof FallbackProvider)
    ? null
    : deps.provider;
  // Every call in a local run passes through the wrapper; it prices the
  // primary and fallback calls and keeps unpriced fallback spend in its own
  // estimate accumulator. Priced spend is the wrapper's real total: no max()
  // against the runtime's aggregate, which would compare estimates for the
  // whole run (#822, #828, #829), and no estimate in total_cost_usdc because
  // the figure is modelled at the stage model's rate, not a charge the
  // fallback provider billed (#943).
  const wrapperPricedMicro = fallback
    ? fallback.cost_primary_micro_usdc + fallback.cost_fallback_micro_usdc
    : 0;
  const wrapperEstimatedMicro = fallback?.cost_fallback_estimated_micro_usdc ?? 0;
  // fallbackCallCount covers a stage that named the fallback provider: the
  // wrapper's own primary was never called (#670).
  const wrapperActive =
    fallback !== null &&
    (fallback.callCount > 0 ||
      fallback.fallbackCallCount > 0 ||
      wrapperPricedMicro > 0 ||
      wrapperEstimatedMicro > 0);
  // Wrapper totals are the whole priced figure. The runtime prices each stage
  // at its resolved model; for an unpriced fallback call the wrapper estimates
  // at that same model through the primary price view, the runtime's own stage
  // lookup (#918), and leaves it unpriceable when that lookup is zero rather
  // than borrowing another model's or vendor's rate (#931). The estimate is
  // reported in its own output and kept out of the priced total (#930, #943).
  const effectiveTotalMicroUsdc = !wrapperActive
    ? result.totalCostMicroUsdc
    : wrapperPricedMicro;
  const {
    providerUsed,
    primaryMicroUsdc: costPrimaryMicroUsdc,
    fallbackMicroUsdc: costFallbackMicroUsdc,
    fallbackEstimatedMicroUsdc: costFallbackEstimatedMicroUsdc,
  } = describeRunCost(wrapperActive ? fallback : null, effectiveTotalMicroUsdc, mode.mode);
  const primaryErrorMessage = fallback?.lastPrimaryError?.message ?? '';

  // The number is what the run spent — the runtime's own usage, no multiplier.
  // `context_mode` used to scale it 3/10/100x for context the runtime never
  // fetched (audit #326); the input is still accepted and carried to the deps,
  // and a runtime that fetches that context can price it from real tokens.
  const totalCostUsdc = computeCostInUsdc(effectiveTotalMicroUsdc);
  const costFallbackEstimatedUsdc = costFallbackEstimatedMicroUsdc / 1_000_000;
  // ---- Stage 4/4: format_output ----
  timings.start('format_output');
  const { findings, stats: formatStats } = formatFindingsWithStats(result.outputs);
  const severityThreshold = readSeverityThresholdFromEnv(params.env);
  const filteredFindings = filterBySeverity(findings, severityThreshold);
  const findingsCount = countFindings(findings);
  const failOn = readFailOnFromEnv(params.env);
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
    const sarifContext = buildSarifContext(params.env);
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
    fallbackEstimatedCostUsdc: costFallbackEstimatedUsdc,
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
  timings.end('format_output');
  writeOutput('timing_json', timings.toJSONString());

  // v0.4.0 — provider-fallback observability. Always written so the consumer
  // can read `provider_used` ('primary' | 'fallback' | 'marketplace')
  // regardless of whether the fallback wrapper was active or skipped.
  writeOutput('provider_used', providerUsed);
  writeOutput('cost_primary_usdc', (costPrimaryMicroUsdc / 1_000_000).toFixed(6));
  writeOutput('cost_fallback_usdc', (costFallbackMicroUsdc / 1_000_000).toFixed(6));
  // Modelled fallback spend gets its own stage-rate name so a consumer can
  // tell a runtime-parity estimate from priced fallback spend (#930, #943,
  // #949). The old name remains as an alias for v0.6.57/v0.6.58 consumers.
  writeOutput(
    'cost_fallback_estimated_at_stage_rate_usdc',
    costFallbackEstimatedUsdc.toFixed(6),
  );
  writeOutput('cost_fallback_estimated_usdc', costFallbackEstimatedUsdc.toFixed(6));
  // Every fallback call whose billed model the fallback catalogue could not
  // price: both modelled estimates and unresolved calls (#941, #947).
  writeOutput(
    'cost_fallback_unpriced_calls',
    String(fallback?.fallbackUnpricedCalls ?? 0),
  );
  // The unpriced subset whose stage-rate estimate also resolved to zero:
  // its spend appears in no cost output (#941, #947).
  writeOutput(
    'cost_fallback_unresolved_calls',
    String(fallback?.fallbackUnresolvedEstimateCalls ?? 0),
  );
  writeOutput('provider_primary_error', primaryErrorMessage);
  if (fallback && fallback.fallbackCallCount > 0) {
    // fallbackCallCount counts every call the fallback served, including a
    // stage that named it; callCount counts primary calls only, so their
    // ratio is not a failure rate and read "1/0" for that stage (#698).
    const why = fallback.lastPrimaryError
      ? ` — retried after a primary error ('${fallback.fallbackOnError}' class)`
      : ' — stage named the fallback provider';
    notice(
      `↻ provider fallback calls: ${fallback.fallbackCallCount} ` +
        `(primary calls: ${fallback.callCount})${why}`,
    );
    if (fallback.fallbackUnpricedCalls > 0) {
      const unresolved = fallback.fallbackUnresolvedEstimateCalls;
      const resolved = fallback.fallbackUnpricedCalls - unresolved;
      const bases = fallback.fallbackEstimateBases;
      const rateLabels = bases.map(({ billedModel, rateModel }) =>
        billedModel === rateModel
          ? `the '${rateModel}' stage rate`
          : `the '${rateModel}' stage rate for billed '${billedModel}'`,
      );
      const modelled = `${resolved} modelled at ${rateLabels.join(', ')} (runtime parity, not a provider charge)`;
      const estimateNote =
        resolved === fallback.fallbackUnpricedCalls
          ? ` — ${modelled}`
          : bases.length === 0
            ? ` — ${unresolved} without any price estimate`
            : ` — ${modelled}, ${unresolved} without any price estimate`;
      notice(
        `↻ provider fallback: ${fallback.fallbackUnpricedCalls} unpriced fallback call(s)` +
          estimateNote,
      );
    }
  }
  // (The `context_mode` auto-suggestion that lived here is gone with the
  // multiplier: the mode does not change the run time either, so advising a
  // "cheaper" mode would advise nothing.)

  // v0.3.4 — webhook notification (Slack / Discord / Teams). Failures are
  // non-fatal: the pipeline result is unaffected, `webhook_status` output
  // captures the outcome (`sent` / `skipped` / `failed`).
  const prContext = readPullRequestContextFromEnv(params.env);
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
      ...(costFallbackEstimatedUsdc > 0
        ? { fallback_estimated_cost_usdc: costFallbackEstimatedUsdc.toFixed(6) }
        : {}),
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

  notice(
    `✓ pipeline complete: ${stageCount} stages, ${totalMs}ms, ~$${totalCostUsdc.toFixed(6)} USDC` +
      (costFallbackEstimatedUsdc > 0
        ? ` (plus ~$${costFallbackEstimatedUsdc.toFixed(6)} USDC modelled fallback estimate at stage rate, not a provider charge)`
        : ''),
  );
  return 0;
}

/**
 * The `$GITHUB_OUTPUT` key a stage id becomes.
 *
 * A stage id is spec text, so it can hold a newline (forging another output)
 * or `=` (which the runner reads as the key/value separator). Sanitizing is
 * the only safe move here: throwing inside the stage hook or the server loop
 * would fail an already-completed — and possibly already-billed — run
 * (#697, #704).
 */
function stageOutputKey(stageId: string): string {
  // Percent-escape the characters the runner parses as structure (CR, LF and
  // the key/value `=`) and `%` itself so the mapping stays injective: 'a/b'
  // and 'a_b' no longer collapse into one key and overwrite each other
  // (#704, #714). Safe ids pass through unchanged.
  const escaped = stageId.replace(
    /[%=\r\n]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  );
  return `stage_${escaped}`;
}

/**
 * Env a pipeline spec may read through `${VAR}`.
 *
 * The expanded text is sent to the model, written to `$GITHUB_OUTPUT` as
 * `stage_<id>_output`, rendered into the step summary and posted to the
 * webhook — so a secret that reaches the expansion reaches all of them. The
 * provider key is never added here (the providers get it directly), the
 * action's own `INPUT_*` map is kept out, and secret-shaped variables from
 * the runner env are dropped: a spec that asks for one fails with
 * MISSING_ENV_VAR instead of leaking it.
 *
 * The name filter is a filter, not a proof: a credential under a name no
 * keyword covers would pass (#706). Specs should read AGENTSMARKET_* and
 * never pass secrets through the expansion.
 *
 * `INPUT_*` is dropped as a whole because webhook_url is a credential that
 * matches no keyword in SECRET_ENV_NAME — notifier.ts documents the Slack /
 * Discord URL as its only auth. Specs read AGENTSMARKET_* instead.
 */
const SECRET_ENV_NAME =
  /(^|_)(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CRED|CREDENTIALS?|URL|CERT|WEBHOOK|HOOK|PAT|AUTH|SESSION)($|_)/i;

export function buildPipelineExpansionEnv(
  inputs: import('./inputs.js').ActionInputs,
  baseEnv: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(baseEnv)) {
    if (name.startsWith('INPUT_')) continue;
    if (!SECRET_ENV_NAME.test(name)) env[name] = value;
  }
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
function buildSarifContext(
  env: NodeJS.ProcessEnv = process.env,
): import('./formatters/sarif.js').SarifContext {
  const repo = env['GITHUB_REPOSITORY'] ?? '';
  const commitSha = env['GITHUB_SHA'] ?? env['COMMIT_SHA'] ?? '';
  const ref = env['GITHUB_REF'] ?? '';
  const branch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : '';
  return { repo, commit_sha: commitSha, ...(branch.length > 0 ? { branch } : {}) };
}
