/**
 * v0.3.0 — Exponential backoff retry for LLM provider calls.
 *
 * Retries ONLY on transient errors:
 *   - 429 (rate limit, including the Anthropic `Token Plan usage limit reached` literal)
 *   - HTTP 5xx (server errors)
 *   - SDK errors whose class name includes `RateLimit` (Anthropic SDK, OpenAI SDK, etc.)
 *
 * Does NOT retry on:
 *   - 4xx other than 429 (bad request, auth, etc. — caller bug, retrying wastes money)
 *   - Auth errors (401/403) — fix the key, don't retry
 *   - Validation errors — fix the pipeline, don't retry
 *
 * Backoff formula: `min(baseDelayMs * 2^attempt, maxDelayMs)` with optional ±20% jitter.
 * Attempt numbering starts at 0 for the first retry (so 3 retries = attempt 0, 1, 2).
 *
 * No `as any` / `@ts-ignore` — fully typed.
 */

export interface RetryOpts {
  /** Maximum retry attempts after the first failure. Default 3. */
  maxRetries?: number;
  /** Initial backoff in ms; multiplied by 2^attempt. Default 1000. */
  baseDelayMs?: number;
  /** Maximum backoff in ms (cap). Default 30000 (30s). */
  maxDelayMs?: number;
  /** Add ±20% jitter to avoid thundering-herd on shared providers. Default true. */
  jitter?: boolean;
  /** Override the retryable-error predicate (defaults to {@link defaultRetryable}). */
  retryableErrors?: (e: unknown) => boolean;
  /** Hook fired before each retry sleep; useful for logging to GH step summary. */
  onRetry?: (info: RetryAttemptInfo) => void;
  /** Sleep override for tests (defaults to `setTimeout`). */
  sleep?: (ms: number) => Promise<void>;
}

export interface RetryAttemptInfo {
  attempt: number;
  maxRetries: number;
  delayMs: number;
  errorMessage: string;
  errorName: string;
}

export class RetryExhaustedError extends Error {
  readonly attempts: number;
  readonly lastError: unknown;
  constructor(attempts: number, lastError: unknown) {
    const msg = lastError instanceof Error ? lastError.message : String(lastError);
    super(`Retry exhausted after ${attempts} attempts — last error: ${msg}`);
    this.name = 'RETRY_EXHAUSTED';
    this.attempts = attempts;
    this.lastError = lastError;
  }
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_DELAY_MS = 1000;
const DEFAULT_MAX_DELAY_MS = 30_000;
const DEFAULT_JITTER = true;

export function defaultRetryable(e: unknown): boolean {
  if (e === null || e === undefined) return false;
  const err = e as { status?: number; statusCode?: number; code?: string; name?: string; message?: string };
  const status = err.status ?? err.statusCode;
  if (typeof status === 'number') {
    if (status === 429) return true;
    if (status >= 500 && status <= 599) return true;
    return false;
  }
  if (typeof err.name === 'string' && err.name.toLowerCase().includes('ratelimit')) return true;
  if (typeof err.code === 'string' && err.code.toLowerCase().includes('ratelimit')) return true;
  if (typeof err.message === 'string') {
    const lower = err.message.toLowerCase();
    if (lower.includes('429')) return true;
    if (lower.includes('token plan usage limit reached')) return true;
    if (lower.includes('rate limit')) return true;
  }
  return false;
}

export function computeBackoffMs(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  jitter: boolean,
): number {
  if (attempt < 0) attempt = 0;
  const base = Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
  if (!jitter) return base;
  const jitterRange = base * 0.2;
  const offset = (Math.random() * 2 - 1) * jitterRange;
  return Math.max(0, Math.round(base + offset));
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const baseDelayMs = opts.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxDelayMs = opts.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  const jitter = opts.jitter ?? DEFAULT_JITTER;
  const isRetryable = opts.retryableErrors ?? defaultRetryable;
  const onRetry = opts.onRetry;
  const sleep =
    opts.sleep ?? ((ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms)));

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= maxRetries || !isRetryable(e)) {
        if (attempt >= maxRetries && isRetryable(e)) {
          throw new RetryExhaustedError(attempt + 1, e);
        }
        throw e;
      }
      const delayMs = computeBackoffMs(attempt, baseDelayMs, maxDelayMs, jitter);
      if (onRetry) {
        onRetry({
          attempt,
          maxRetries,
          delayMs,
          errorMessage: e instanceof Error ? e.message : String(e),
          errorName: e instanceof Error && e.name ? e.name : 'Error',
        });
      }
      await sleep(delayMs);
      attempt += 1;
    }
  }
}
