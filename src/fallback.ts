/**
 * v0.4.0 — Provider fallback wrapper.
 *
 * Goal: resilience. If the primary LLM provider returns a transient error
 * (HTTP 429 rate-limit, HTTP 408 / connection timeout, HTTP 5xx server error),
 * automatically retry the same prompt on a configured fallback provider. The
 * action exposes which provider ultimately served the call, plus per-provider
 * cost, so consumers can bill correctly and detect degraded paths.
 *
 * Design:
 *
 *   - {@link FallbackProvider} implements the runtime's `LLMProvider` interface
 *     so it can be dropped in as `deps.provider` without any runtime changes.
 *     When `fallback` is `null` the wrapper is a transparent passthrough — its
 *     `name`/`models`/`supports()` mirror the primary so existing consumers
 *     (`buildExecutorDeps` callers, the v0.3.x provider wiring tests) see the
 *     exact same surface.
 *
 *   - {@link callProviderWithFallback} is the public entry point per task
 *     spec: takes a prompt + options, returns `{ result, provider_used,
 *     primary_error }`. Both `generateText` and `generateJson` delegate here
 *     so the runtime's pipeline loop sees one LLM call per stage regardless
 *     of whether fallback fired, and both share the counters and the cost
 *     totals.
 *
 *   - Error classification uses {@link isRetryableError}, a focused predicate
 *     (NOT a copy of `defaultRetryable` from `retry.ts`) that respects the
 *     `fallback_on_error` filter. The default `any` mode retries on all three
 *     transient classes — narrower modes (`rate_limit`, `timeout`,
 *     `server_error`) only fire for their specific class.
 *
 *   - Cost is tracked per-call: each successful generate resolves the actual
 *     model + token usage via the supplied `MicroUsdcPricer` and accumulates
 *     to `cost_primary_micro_usdc` or `cost_fallback_micro_usdc`. A fallback
 *     call whose own price list resolves zero increments
 *     `fallbackUnpricedCalls` and its tokens are estimated into the separate
 *     `cost_fallback_estimated_micro_usdc` accumulator (incrementing
 *     `fallbackUnresolvedEstimateCalls` when that estimate is also zero), so
 *     `cost_fallback_micro_usdc` stays the real priced sum. The estimate is a
 *     modelled figure priced at the stage's resolved model rate for runtime
 *     parity, reported in `cost_fallback_estimated_at_stage_rate_usdc` (alias
 *     `cost_fallback_estimated_usdc`) and never added to `total_cost_usdc`
 *     (#930, #943, #949); both unpriced and unresolved counts are emitted as
 *     outputs too (#941, #947). The runtime sees `deps.pricing` for its own
 *     `totalCostMicroUsdc` accounting, which may be inaccurate when fallback
 *     fires (it prices against the stage's declared model, not the fallback's
 *     actual model).
 *     The fallback prices the model it actually ran through its own price
 *     view first (#855, #859, #865). If that resolves zero, the wrapper
 *     estimates the call at the stage's resolved model (`opts.model`) through
 *     the price view of the provider that owns that model id (#918, #955) —
 *     so a fallback-side id is mapped with the fallback's rules instead of the
 *     primary's — and records the billed and rate models together in
 *     `fallbackEstimateBases` so the notice names both when they differ
 *     (#929). If that lookup is also zero the call stays unpriceable instead
 *     of borrowing another model's or vendor's rate (#931). `run.ts` keeps
 *     the wrapper's priced accumulators as the total and writes the estimate
 *     to its own stage-rate cost output (#930, #943, #949).
 *
 *   - When both providers fail, {@link BothProvidersFailedError} carries the
 *     primary error as `cause` and the fallback error as `fallbackCause` so
 *     a single try/catch at the action boundary can surface both messages in
 *     `$GITHUB_STEP_SUMMARY` without losing detail.
 */

import { z } from 'zod';
import {
  parseJsonLenient,
  JSON_ONLY_INSTRUCTION,
  JSON_SYSTEM_PROMPT,
  type LLMProvider,
  type GenerateOptions,
  type GenerateResult,
  type TokenUsage,
} from '@agentsmarket/pipeline-runtime';

export type FallbackOnErrorMode = 'rate_limit' | 'timeout' | 'server_error' | 'any';

export const FALLBACK_ON_ERROR_MODES: readonly FallbackOnErrorMode[] = [
  'rate_limit',
  'timeout',
  'server_error',
  'any',
];

export const DEFAULT_FALLBACK_ON_ERROR: FallbackOnErrorMode = 'any';

export type ProviderRole = 'primary' | 'fallback';

// Shared status words for standalone 429/5xx digits (#959). Rate-limit
// phrases are checked separately so "limit 500" is not mistaken for 5xx.
const STATUS_CONTEXT_WORDS =
  /\b(?:http|upstream|status|server|gateway|response|got|back|error|provider)\b/;

// Provider error labels often use underscores/hyphens ("rate_limit_error"),
// where \b around "rate"/"limit" does not match (#960).
const RATE_LIMIT_TEXT = /rate[_-]?limit|quota/;

function hasRateLimitStatus(message: string): boolean {
  if (/\btoo many requests?\b/.test(message) || RATE_LIMIT_TEXT.test(message)) {
    return true;
  }
  // Bare 429 digits only mean an HTTP status when they stand alone; "gpt-429"
  // or a request id "4291" are not rate limits (#902, #953). They qualify with
  // status context, a leading/parenthesized status position, or ":"/"="
  // (#960); a trailing bare number may still be an id.
  if (!/(?:^|[^\w-])429(?![\w-])/.test(message)) return false;
  return (
    STATUS_CONTEXT_WORDS.test(message) ||
    /\b(?:rate|limit)\b/.test(message) ||
    /^\s*\(?\s*429(?![\w-])/.test(message) ||
    /[([]\s*429\s*[)\]]/.test(message) ||
    /(?::|=)\s*429(?![\w-])/.test(message)
  );
}

export type ErrorClass = 'rate_limit' | 'timeout' | 'server_error' | 'non_retryable' | 'unknown';

export interface MicroUsdcPricer {
  /**
   * `provider` names the vendor whose model-id rules apply to this lookup.
   * The executor's price view maps by it per call so one shared catalogue
   * can price both roles without a baked-in mapping (#954); views that
   * already know their provider ignore it.
   */
  resolveCostMicroUsdc(
    model: string,
    usage: TokenUsage,
    provider?: string,
  ): Promise<number>;
}

export function classifyError(e: unknown): ErrorClass {
  if (e === null || e === undefined) return 'non_retryable';
  const err = e as {
    status?: number;
    statusCode?: number;
    code?: string;
    name?: string;
    message?: string;
  };
  const status = err.status ?? err.statusCode;
  if (typeof status === 'number') {
    if (status === 429) return 'rate_limit';
    if (status === 408) return 'timeout';
    if (status >= 500 && status <= 599) return 'server_error';
    if (status >= 400 && status <= 499) return 'non_retryable';
  }
  const name = typeof err.name === 'string' ? err.name.toLowerCase() : '';
  const code = typeof err.code === 'string' ? err.code.toLowerCase() : '';
  const message = typeof err.message === 'string' ? err.message.toLowerCase() : '';

  if (name.includes('ratelimit') || code.includes('ratelimit')) return 'rate_limit';
  if (
    name.includes('timeout') ||
    code === 'etimedout' ||
    code === 'econnreset' ||
    code === 'enotfound' ||
    code === 'eai_again'
  ) {
    return 'timeout';
  }
  if (name.includes('server') || code.startsWith('5')) return 'server_error';

  if (
    message.includes('rate limit') ||
    message.includes('token plan usage limit reached') ||
    hasRateLimitStatus(message)
  ) {
    return 'rate_limit';
  }
  if (message.includes('timeout') || message.includes('timed out') || message.includes('etimedout')) {
    return 'timeout';
  }
  // Bare 5xx digits only mean an HTTP status when they stand alone and the
  // message has status context; "<= 500" tokens or "gpt-500" are not 5xx (#902).
  const hasServerStatus =
    /(?:^|[^\w-])(?:500|502|503|504)(?![\w-])/.test(message) &&
    STATUS_CONTEXT_WORDS.test(message);
  if (
    hasServerStatus ||
    message.includes('server error') ||
    message.includes('bad gateway') ||
    message.includes('service unavailable') ||
    message.includes('gateway timeout')
  ) {
    return 'server_error';
  }
  return 'unknown';
}

const MODE_TO_CLASSES: Record<FallbackOnErrorMode, ReadonlySet<ErrorClass>> = {
  rate_limit: new Set<ErrorClass>(['rate_limit']),
  timeout: new Set<ErrorClass>(['timeout']),
  server_error: new Set<ErrorClass>(['server_error']),
  any: new Set<ErrorClass>(['rate_limit', 'timeout', 'server_error', 'unknown']),
};

export function isRetryableError(e: unknown, mode: FallbackOnErrorMode): boolean {
  const cls = classifyError(e);
  return MODE_TO_CLASSES[mode].has(cls);
}

export class BothProvidersFailedError extends Error {
  readonly primary: Error;
  readonly fallback: Error;
  constructor(primary: Error, fallback: Error) {
    super(
      `Both providers failed: primary '${primary.message}'; fallback '${fallback.message}'`,
    );
    this.name = 'BOTH_PROVIDERS_FAILED';
    this.primary = primary;
    this.fallback = fallback;
    const chained = new Error(primary.message);
    chained.cause = fallback;
    chained.stack = primary.stack;
    this.cause = chained;
  }
}

export interface FallbackProviderOptions {
  hasFallback: boolean;
  fallbackOnError?: FallbackOnErrorMode;
  pricing: MicroUsdcPricer;
  /**
   * The fallback provider's price view over the shared catalogue: the same
   * composite as `pricing`, mapped with the fallback provider's model-id
   * rules. Without it every fallback call priced at zero (#625, #821).
   * Defaults to `pricing` so existing callers keep one pricer. The wrapper
   * passes the owning provider on every call, so a shared provider-aware
   * view prices both roles correctly (#954).
   */
  fallbackPricing?: MicroUsdcPricer;
  /**
   * The configured `primary_model`. The model resolver hands it to every
   * stage as the agent default, so this — not the provider's class constants —
   * is the id a stage inherited. A custom `primary_model` ('gpt-4o',
   * 'MiniMax-M1') used to look stage-chosen, so a gateway fallback was sent
   * that bare id and 404ed (#682).
   */
  primaryModel?: string;
  /**
   * The model the fallback provider runs when the caller's model is not one
   * the fallback supports. Without it the wrapper sent the stage's model
   * (the primary's id) to the fallback, so the configured fallback_model
   * passed validation and never reached the wire (#661).
   */
  fallbackModel?: string;
}

export interface FallbackCallResult {
  result: GenerateResult;
  provider_used: ProviderRole;
  primary_error?: Error;
}

/**
 * One distinct estimate basis: the model the fallback actually served and the
 * model whose rate priced the estimate (#929).
 */
export interface FallbackEstimateBasis {
  billedModel: string;
  rateModel: string;
}

/** The prompt and options a JSON answer gets, wherever it is sent from. */
function shapeJson(
  prompt: string,
  opts: GenerateOptions,
): { prompt: string; opts: GenerateOptions } {
  return {
    prompt: prompt + JSON_ONLY_INSTRUCTION,
    // `??`, like the providers: an empty system prompt is a prompt the caller
    // chose, not a missing one.
    opts: { ...opts, system: opts.system ?? JSON_SYSTEM_PROMPT },
  };
}

export class FallbackProvider implements LLMProvider {
  /**
   * The primary provider's name.
   *
   * The wrapper used to call itself 'fallback', and the registry was built
   * around that one wrapper — so a stage naming its provider ('openai') found
   * 'fallback' instead and died with "Provider 'openai' is not registered.
   * Available providers: fallback". Every published spec names its provider,
   * so every one of them died as soon as a fallback was configured. The
   * wrapper answers to the primary's name; the fallback is registered under
   * its own (see executor-deps.ts).
   */
  readonly name: string;
  readonly models: readonly string[];
  readonly simpleModel: string;
  readonly complexModel: string;
  readonly hasFallback: boolean;
  readonly fallbackOnError: FallbackOnErrorMode;

  private readonly primary: LLMProvider;
  private readonly fallback: LLMProvider | null;
  private readonly pricing: MicroUsdcPricer;
  private readonly fallbackPricing: MicroUsdcPricer;
  private readonly fallbackModel: string | undefined;
  private readonly primaryModel: string | undefined;

  /** Real primary spend priced through `pricing`. */
  cost_primary_micro_usdc = 0;
  /** Real priced fallback spend; excludes the estimate accumulator (#834). */
  cost_fallback_micro_usdc = 0;
  /**
   * Estimated spend for fallback calls whose own price list resolved zero,
   * priced at the stage's resolved model through the primary price view for
   * runtime parity (#822, #829, #834, #918, #949). A modelled figure, not a
   * provider charge: reported separately from `cost_fallback_micro_usdc`
   * under `cost_fallback_estimated_at_stage_rate_usdc` (alias
   * `cost_fallback_estimated_usdc`; #930, #949) and never added to
   * `total_cost_usdc` (#943); a zero lookup leaves the call unresolved
   * instead of borrowing another model's or vendor's rate (#931) and is
   * counted in `cost_fallback_unresolved_calls` (#941, #947).
   */
  cost_fallback_estimated_micro_usdc = 0;

  callCount = 0;
  fallbackCallCount = 0;
  /**
   * Fallback calls whose own price list resolved zero (#822, #834); `run.ts`
   * reports the count in its notice and as `cost_fallback_unpriced_calls`
   * (#947). `fallbackUnresolvedEstimateCalls` is the subset whose estimate
   * also resolved zero.
   */
  fallbackUnpricedCalls = 0;
  /**
   * Unpriced fallback calls whose estimate also resolved zero (#835, #839,
   * #840); `run.ts` reports them as unpriceable in its notice (#847) and as
   * the `cost_fallback_unresolved_calls` output (#941, #947).
   */
  fallbackUnresolvedEstimateCalls = 0;
  /**
   * Distinct billed/rate model pairs whose rates produced fallback estimates
   * (#861, #929); `run.ts` names both when they differ.
   */
  fallbackEstimateBases: FallbackEstimateBasis[] = [];

  lastPrimaryError: Error | undefined = undefined;

  private _lastResult: GenerateResult | undefined = undefined;
  private _lastProviderUsed: ProviderRole | undefined = undefined;
  private _fallbackView: LLMProvider | null | undefined = undefined;

  constructor(
    primary: LLMProvider,
    fallback: LLMProvider | null,
    opts: FallbackProviderOptions,
  ) {
    if (!primary) {
      throw new Error('FallbackProvider: primary provider is required');
    }
    this.primary = primary;
    this.fallback = fallback;
    this.hasFallback = opts.hasFallback && fallback !== null;
    this.fallbackOnError = opts.fallbackOnError ?? DEFAULT_FALLBACK_ON_ERROR;
    this.pricing = opts.pricing;
    this.fallbackPricing = opts.fallbackPricing ?? opts.pricing;
    this.fallbackModel = opts.fallbackModel || undefined;
    this.primaryModel = opts.primaryModel || undefined;

    this.name = primary.name;

    // The wrapper answers to the primary's name, so its surface is the
    // primary's: the fallback's models belong to the fallback's registry
    // entry (`fallbackView`). A merged list made the resolver accept a model
    // only the fallback serves and then send it to the primary (#690).
    this.models = primary.models;

    this.simpleModel = primary.simpleModel;
    this.complexModel = primary.complexModel;
  }

  supports(model: string): boolean {
    // Only the models the primary will actually run. A gateway fallback
    // claims every id, but this entry resolves to the primary, not to the
    // gateway; a stage naming the gateway finds its own entry (#689, #690).
    return this.primary.supports(model);
  }

  async callProviderWithFallback(
    prompt: string,
    opts: GenerateOptions,
  ): Promise<FallbackCallResult> {
    const primaryOutcome = await this.tryPrimary(prompt, opts);
    if (primaryOutcome.ok) {
      return { result: primaryOutcome.result, provider_used: 'primary' };
    }
    const primaryError = primaryOutcome.error;
    this.lastPrimaryError = primaryError;
    if (!this.fallback) {
      throw primaryError;
    }
    if (!isRetryableError(primaryError, this.fallbackOnError)) {
      throw primaryError;
    }
    return await this.tryFallback(this.fallback, prompt, opts, primaryError);
  }

  async generateText(prompt: string, opts: GenerateOptions): Promise<GenerateResult> {
    const out = await this.callProviderWithFallback(prompt, opts);
    return out.result;
  }

  async generateJson<T>(
    prompt: string,
    schema: z.ZodSchema<T>,
    opts: GenerateOptions,
  ): Promise<T> {
    // Through generateText on purpose: a provider's generateJson returns the
    // parsed value without usage, so calling it directly left the call
    // unpriced and unattributed. The text path shares tryPrimary/tryFallback
    // — counters, per-provider cost, provider_used and the fallback notice.
    const shaped = shapeJson(prompt, opts);
    const { text } = await this.generateText(shaped.prompt, shaped.opts);
    return schema.parse(parseJsonLenient(text));
  }

  /**
   * The fallback provider as a stage that names it sees it.
   *
   * The registry used to hold the raw provider under its own name, so a
   * stage declaring `provider: <fallback>` spent tokens this wrapper never
   * saw: the cost landed only in the runtime's total, and
   * `cost_primary_usdc + cost_fallback_usdc` disagreed with
   * `total_cost_usdc` (#603). Once another stage did go through the wrapper,
   * `total_cost_usdc` preferred the wrapper's smaller sum and under-reported
   * the run (#617). Every call that reaches a provider goes through this
   * wrapper: a direct fallback call is a fallback call.
   */
  get fallbackView(): LLMProvider | null {
    if (this._fallbackView !== undefined) return this._fallbackView;
    const fallback = this.fallback;
    this._fallbackView = !fallback
      ? null
      : {
          name: fallback.name,
          // The same union `supports` accepts, so mismatch errors and
          // models-based lookups see every id this view can resolve (#913).
          models: [...new Set([...fallback.models, ...this.primary.models])],
          simpleModel: fallback.simpleModel,
          complexModel: fallback.complexModel,
          // A stage that names the fallback without `model:` inherits the
          // primary's agent default; modelForFallback maps that id to the
          // configured fallback model, so the registry must accept it (#907).
          supports: (model: string) =>
            fallback.supports(model) || this.primary.supports(model),
          generateText: async (prompt: string, opts: GenerateOptions = {}) =>
            (await this.useFallback(fallback, prompt, opts)).result,
          generateJson: async <T>(
            prompt: string,
            schema: z.ZodSchema<T>,
            opts: GenerateOptions = {},
          ): Promise<T> => {
            const shaped = shapeJson(prompt, opts);
            const { result } = await this.useFallback(fallback, shaped.prompt, shaped.opts);
            return schema.parse(parseJsonLenient(result.text));
          },
        };
    return this._fallbackView;
  }

  private async tryPrimary(
    prompt: string,
    opts: GenerateOptions,
  ): Promise<{ ok: true; result: GenerateResult } | { ok: false; error: Error }> {
    this.callCount += 1;
    const modelForCost = this.modelForCost(opts);
    try {
      const result = await this.primary.generateText(prompt, opts);
      const micro = await this.pricing.resolveCostMicroUsdc(
        modelForCost,
        result.usage,
        this.primary.name,
      );
      this.cost_primary_micro_usdc += micro;
      this._lastResult = result;
      this._lastProviderUsed = 'primary';
      return { ok: true, result };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e : new Error(String(e)) };
    }
  }

  /** `fallback` is passed in narrowed, so no redundant null guard is needed here. */
  private async tryFallback(
    fallback: LLMProvider,
    prompt: string,
    opts: GenerateOptions,
    primaryError: Error,
  ): Promise<FallbackCallResult> {
    return this.useFallback(fallback, prompt, opts, primaryError);
  }

  /**
   * One call to the fallback provider, priced and counted.
   *
   * `primaryError` is absent when a stage named the fallback provider itself:
   * nothing failed, so there is no primary error to report and no
   * both-providers-failed error to build.
   */
  private async useFallback(
    fallback: LLMProvider,
    prompt: string,
    opts: GenerateOptions,
    primaryError?: Error,
  ): Promise<FallbackCallResult> {
    this.fallbackCallCount += 1;
    // No primary error means the stage itself named the fallback provider.
    const model = this.modelForFallback(opts, fallback, primaryError === undefined);
    try {
      const result = await fallback.generateText(prompt, { ...opts, model });
      const micro = await this.fallbackPricing.resolveCostMicroUsdc(
        model,
        result.usage,
        fallback.name,
      );
      if (micro === 0) {
        // The fallback model is missing from its price list (or the catalogue
        // fetch failed). Estimate its tokens in a separate accumulator so the
        // priced sum stays the real fallback cost; run.ts reports the estimate
        // in its own output and never adds it to total_cost_usdc (#822, #829,
        // #930, #943).
        // `model` — what the fallback actually ran — was just priced through
        // `fallbackPricing` and resolved zero, so it is unpriceable. Estimate
        // at the stage's resolved model with the provider that owns that id
        // (#846, #918, #955): a fallback-side model maps with the fallback's
        // rules, a stage that inherited the primary's model maps with the
        // primary's. No other rung borrows a rate from a model the fallback
        // did not serve or from the primary vendor's catalogue (#929, #931);
        // a still-zero lookup stays unresolved. Record the billed/rate pair so
        // the notice names both when they differ (#929).
        this.fallbackUnpricedCalls += 1;
        const estimateModel = this.primaryEstimateModel(opts);
        const estimateProvider = this.estimateProvider(
          estimateModel,
          fallback,
          primaryError === undefined,
        );
        const estimate = await this.pricing.resolveCostMicroUsdc(
          estimateModel,
          result.usage,
          estimateProvider,
        );
        if (estimate === 0) {
          this.fallbackUnresolvedEstimateCalls += 1;
        } else if (
          !this.fallbackEstimateBases.some(
            (basis) => basis.billedModel === model && basis.rateModel === estimateModel,
          )
        ) {
          this.fallbackEstimateBases.push({ billedModel: model, rateModel: estimateModel });
        }
        this.cost_fallback_estimated_micro_usdc += estimate;
      } else {
        this.cost_fallback_micro_usdc += micro;
      }
      this._lastResult = result;
      this._lastProviderUsed = 'fallback';
      return { result, provider_used: 'fallback', ...(primaryError ? { primary_error: primaryError } : {}) };
    } catch (fallbackError) {
      const fbErr =
        fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError));
      if (!primaryError) throw fbErr;
      throw new BothProvidersFailedError(primaryError, fbErr);
    }
  }

  get lastProviderUsed(): ProviderRole | undefined {
    return this._lastProviderUsed;
  }

  get lastResult(): GenerateResult | undefined {
    return this._lastResult;
  }

  private modelForCost(opts: GenerateOptions): string {
    if (typeof opts.model === 'string' && opts.model.length > 0) return opts.model;
    // The providers pick complexModel when no model is named and the stage is
    // complex; pricing simpleModel under-reported every skill call (#675).
    return opts.complexity === 'complex' ? this.primary.complexModel : this.primary.simpleModel;
  }

  /**
   * The provider whose model-id rules own the stage-rate estimate.
   *
   * A stage can name the fallback provider, so its resolved model belongs to
   * the fallback side; an automatic retry normally estimates from the
   * primary's stage model. An inherited primary model (configured
   * `primary_model` or the primary's defaults) stays primary-mapped even when
   * a gateway fallback ran its configured model instead (#929, #955).
   */
  private estimateProvider(
    estimateModel: string,
    fallback: LLMProvider,
    stageNamedFallback: boolean,
  ): string {
    const inherited =
      estimateModel === this.primaryModel ||
      estimateModel === this.primary.simpleModel ||
      estimateModel === this.primary.complexModel;
    if (inherited) return this.primary.name;
    if (
      fallback.supports(estimateModel) &&
      (!this.primary.supports(estimateModel) || stageNamedFallback)
    ) {
      return fallback.name;
    }
    return this.primary.name;
  }

  /**
   * The model whose rate estimates an unpriced fallback call.
   *
   * The runtime prices every stage at its resolved model (`opts.model`), so
   * the estimate uses that same id (#918); `estimateProvider` chooses the
   * provider whose id rules map it (#955). Direct wrapper callers without a
   * model fall back to the configured agent default or the primary provider's
   * own default. A zero lookup stays unresolved rather than borrowing another
   * model's or vendor's rate (#931).
   */
  private primaryEstimateModel(opts: GenerateOptions): string {
    if (typeof opts.model === 'string' && opts.model.length > 0) return opts.model;
    if (this.primaryModel) return this.primaryModel;
    return opts.complexity === 'complex' ? this.primary.complexModel : this.primary.simpleModel;
  }

  /**
   * The model the fallback provider is asked for, and priced with.
   *
   * An automatic retry runs the configured fallback model even when the
   * fallback provider claims the stage's model: gateway providers (`*`)
   * claim every id, then 404 on the primary's bare model (#669). A stage
   * that names the fallback provider keeps its own model when the provider
   * serves it.
   */
  private modelForFallback(
    opts: GenerateOptions,
    fallback: LLMProvider,
    stageNamedFallback: boolean,
  ): string {
    const asked =
      typeof opts.model === 'string' && opts.model.length > 0 ? opts.model : undefined;
    const gateway = fallback.models.includes('*');
    // A gateway claims every id, so "supports" is not "serves": an id that is
    // the primary's is inherited, not chosen (#677). The configured
    // `primary_model` is what the resolver hands a stage, so it is the id to
    // compare; the class constants cover direct wrapper callers (#682).
    const inherited =
      asked !== undefined &&
      (asked === this.primaryModel ||
        asked === this.primary.simpleModel ||
        asked === this.primary.complexModel);
    const requested = asked !== undefined && fallback.supports(asked) ? asked : undefined;
    if (stageNamedFallback && requested !== undefined && !(gateway && inherited)) {
      return requested;
    }
    if (this.fallbackModel) return this.fallbackModel;
    if (requested !== undefined && !(gateway && inherited)) return requested;
    return opts.complexity === 'complex' ? fallback.complexModel : fallback.simpleModel;
  }
}

export function createFallbackProvider(
  primary: LLMProvider,
  fallback: LLMProvider | null,
  opts: FallbackProviderOptions,
): LLMProvider {
  if (fallback === null || !opts.hasFallback) return primary;
  return new FallbackProvider(primary, fallback, opts);
}
