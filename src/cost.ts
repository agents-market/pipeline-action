/**
 * v0.3.2 — cost computation extracted from the v0.3.1 wiring for testability.
 *
 * The pipeline runtime reports total cost in **micro-USDC** (1e-6 USDC).
 * This module converts to human-readable USDC and applies the optional
 * `context_mode` multiplier declared by the action input.
 *
 * Why a pure function:
 *   - `run.ts` previously inlined `totalCostMicroUsdc / 1_000_000`. Extracting
 *     it lets us lock the conversion factor (1e6) behind a unit test and
 *     stage future changes (e.g. a context-mode pricing adjustment) without
 *     touching the action lifecycle file.
 *   - The `contextModeMultiplier` parameter is currently a no-op at 1.0:
 *     the runtime is responsible for fetching the actual code context, and
 *     v0.3.2 only propagates the declaration through. We thread the
 *     multiplier through anyway so a future runtime version that reports
 *     base cost + mode-driven uplift can hook in without an action-side
 *     signature change.
 *
 * Public API:
 *   - `computeCostInUsdc(usage, contextModeMultiplier)` — pure, no I/O.
 *   - `CONTEXT_MODE_MULTIPLIERS` — the documented 1x / 3x / 10x / 100x table
 *     keyed by `ContextMode` (see `inputs.ts`). Kept here as a constant so
 *     future code (e.g. step-summary auto-suggestions) can read it without
 *     importing the runtime action inputs.
 *
 * No new dependencies — `number` arithmetic only.
 */

import type { ContextMode } from './inputs.js';

/**
 * Per-mode cost multiplier declared by the `context_mode` action input.
 * Matches the heuristic in `action.yml` and `inputs.ts`:
 *   - `diff`     — PR diff only (~1x cost baseline).
 *   - `imports`  — diff + imported types (~3x, default).
 *   - `related`  — diff + files importing changed files (~10x).
 *   - `full`     — diff + every `.ts`/`.py` file in repo (~100x).
 */
export const CONTEXT_MODE_MULTIPLIERS: Readonly<Record<ContextMode, number>> = {
  diff: 1,
  imports: 3,
  related: 10,
  full: 100,
};

/**
 * Convert pipeline-runtime usage (micro-USDC) to human-readable USDC and
 * apply the context-mode multiplier.
 *
 * @param usageMicroUsdc           Total cost reported by the runtime, in micro-USDC (1e-6 USDC). Must be >= 0.
 * @param contextModeMultiplier    Multiplier from `CONTEXT_MODE_MULTIPLIERS`. Must be >= 0.
 * @returns                        Cost in USDC as a plain `number`.
 *
 * Behaviour:
 *   - Negative inputs are clamped to 0 (defensive — the runtime never
 *     reports negatives, but a stray test or a manual mock might).
 *   - NaN inputs return 0 (defensive — `Math.max` on NaN yields NaN, so
 *     we explicitly handle it).
 *   - Result is **not** rounded here. Callers format with `.toFixed(6)`
 *     when they need a 6-decimal USDC string (matches v0.3.0/v0.3.1
 *     behavior in `writeActionSummary` / `writeOutput('total_cost_usdc', …)`).
 */
export function computeCostInUsdc(
  usageMicroUsdc: number,
  contextModeMultiplier: number,
): number {
  if (!Number.isFinite(usageMicroUsdc) || usageMicroUsdc < 0) return 0;
  if (!Number.isFinite(contextModeMultiplier) || contextModeMultiplier < 0) return 0;
  return (usageMicroUsdc / 1_000_000) * contextModeMultiplier;
}
