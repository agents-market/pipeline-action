/**
 * The cost of a run, in USDC.
 *
 * The pipeline runtime reports the tokens it actually spent, in micro-USDC
 * (1e-6 USDC). This module turns that into the number a reader sees — and
 * nothing else.
 *
 * It used to multiply the reported cost by the `context_mode` input: 3x for
 * `imports` (the default), 10x for `related`, 100x for `full`. The runtime
 * never fetched that context — the input declared a mode and the action
 * priced it anyway — so on 07.12 a review of a 10 KB diff reported $0.146
 * where the same run reported $0.051 with `context_mode=diff`, for the same
 * tokens (audit #326). The multiplier is gone: the number is what was spent.
 *
 * `context_mode` is still accepted and still carried to the executor deps —
 * a runtime that learns to fetch the context can price it then, from the
 * tokens it reads.
 *
 * No new dependencies — `number` arithmetic only.
 */

export function computeCostInUsdc(usageMicroUsdc: number): number {
  if (!Number.isFinite(usageMicroUsdc) || usageMicroUsdc < 0) return 0;
  return usageMicroUsdc / 1_000_000;
}
