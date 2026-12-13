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
 *     to `cost_primary_micro_usdc` or `cost_fallback_micro_usdc`. The runtime
 *     sees `deps.pricing` for its own `totalCostMicroUsdc` accounting, which
 *     may be inaccurate when fallback fires (it prices against the stage's
 *     declared model, not the fallback's actual model). `run.ts` therefore
 *     uses the wrapper's per-provider totals for the cost outputs so
 *     `cost_usdc == total_cost_usdc` regardless of the fallback path.
 *
 *   - When both providers fail, {@link BothProvidersFailedError} carries the
 *     primary error as `cause` and the fallback error as `fallbackCause` so
 *     a single try/catch at the action boundary can surface both messages in
 *     `$GITHUB_STEP_SUMMARY` without losing detail.
 */

import { z } from 'zod';
import {
  parseJsonLenient,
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

export type ErrorClass = 'rate_limit' | 'timeout' | 'server_error' | 'non_retryable' | 'unknown';

export interface MicroUsdcPricer {
  resolveCostMicroUsdc(model: string, usage: TokenUsage): Promise<number>;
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
    message.includes('429') ||
    message.includes('rate limit') ||
    message.includes('token plan usage limit reached')
  ) {
    return 'rate_limit';
  }
  if (message.includes('timeout') || message.includes('timed out') || message.includes('etimedout')) {
    return 'timeout';
  }
  if (
    message.includes('500') ||
    message.includes('502') ||
    message.includes('503') ||
    message.includes('504') ||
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
}

export interface FallbackCallResult {
  result: GenerateResult;
  provider_used: ProviderRole;
  primary_error?: Error;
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

  cost_primary_micro_usdc = 0;
  cost_fallback_micro_usdc = 0;

  callCount = 0;
  fallbackCallCount = 0;

  lastPrimaryError: Error | undefined = undefined;

  private _lastResult: GenerateResult | undefined = undefined;
  private _lastProviderUsed: ProviderRole | undefined = undefined;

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

    this.name = primary.name;

    const seen = new Set<string>();
    const merged: string[] = [];
    for (const m of primary.models) {
      if (!seen.has(m)) {
        seen.add(m);
        merged.push(m);
      }
    }
    if (fallback) {
      for (const m of fallback.models) {
        if (!seen.has(m)) {
          seen.add(m);
          merged.push(m);
        }
      }
    }
    this.models = merged;

    this.simpleModel = primary.simpleModel;
    this.complexModel = primary.complexModel;
  }

  supports(model: string): boolean {
    if (this.primary.supports(model)) return true;
    if (this.fallback && this.fallback.supports(model)) return true;
    return false;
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
    const jsonPrompt = `${prompt}\n\nRespond ONLY with valid JSON. No markdown, no prose, no code fences.`;
    const jsonOpts = opts.system
      ? opts
      // The exact default every provider's generateJson uses; a different
      // wording is a different prompt, and the point is to match them.
      : { ...opts, system: 'You are a JSON generator. Output only valid JSON, nothing else.' };
    const { text } = await this.generateText(jsonPrompt, jsonOpts);
    return schema.parse(parseJsonLenient(text));
  }

  private async tryPrimary(
    prompt: string,
    opts: GenerateOptions,
  ): Promise<{ ok: true; result: GenerateResult } | { ok: false; error: Error }> {
    this.callCount += 1;
    const modelForCost = this.modelForCost(opts);
    try {
      const result = await this.primary.generateText(prompt, opts);
      const micro = await this.pricing.resolveCostMicroUsdc(modelForCost, result.usage);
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
    this.fallbackCallCount += 1;
    const modelForCost = this.fallbackModelForCost(opts, fallback);
    try {
      const result = await fallback.generateText(prompt, opts);
      const micro = await this.pricing.resolveCostMicroUsdc(modelForCost, result.usage);
      this.cost_fallback_micro_usdc += micro;
      this._lastResult = result;
      this._lastProviderUsed = 'fallback';
      return { result, provider_used: 'fallback', primary_error: primaryError };
    } catch (fallbackError) {
      const fbErr =
        fallbackError instanceof Error ? fallbackError : new Error(String(fallbackError));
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
    return this.primary.simpleModel;
  }

  private fallbackModelForCost(opts: GenerateOptions, fallback: LLMProvider): string {
    if (
      typeof opts.model === 'string' &&
      opts.model.length > 0 &&
      fallback.supports(opts.model)
    ) {
      return opts.model;
    }
    return fallback.simpleModel;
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
