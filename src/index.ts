#!/usr/bin/env node
import { readInputs, resolveApiKeyForProvider, type ActionInputs } from './inputs.js';
import { resolvePipelineSource } from './pipeline-source.js';
import { decideExecutionMode } from './execution-mode.js';
import { buildExecutorDeps } from './executor-deps.js';
import { run, ACTION_VERSION } from './run.js';
import { error } from './streaming.js';

// ncc tree-shakes unused exports; re-export postReview() so consumers
// importing from `dist/index.js` keep the dedup helper alive.
export {
  postReview,
  parseSessionMarker,
  buildSessionMarker,
  diffFindings,
  findExistingReview,
  parseEmbeddedFindings,
  buildInlineComments,
  renderReviewBody,
  renderInlineCommentBody,
  countBySeverity,
  findingKey,
  type PostReviewOpts,
  type PostReviewResult,
  type OctokitLike,
  type ReviewListEntry,
  type ReviewInlineComment,
  type ReviewFindingsDiff,
} from './post-review.js';

export const actionName = 'pipeline-action';

async function main(): Promise<void> {
  let inputs: ActionInputs | null = null;
  try {
    inputs = readInputs();
    const params = await resolvePipelineSource(inputs);
    params.inputs = inputs;
    // Decide who pays before buildExecutorDeps picks a provider: with neither
    // credential the provider pick used to throw first and the catch below
    // reported a generic crash naming only provider keys, hiding the
    // marketplace route (#712).
    const mode = decideExecutionMode({
      marketplaceKey: inputs.agent_key,
      providerKey: resolveApiKeyForProvider(inputs.api_key, inputs.primary_provider),
      mock: inputs.mock,
    });
    if (mode.mode === null) {
      error(`✗ ${mode.error}`);
      process.exit(1);
    }
    const deps = await buildExecutorDeps(params);
    const exitCode = await run({ params, deps });
    process.exit(exitCode);
  } catch (err: unknown) {
    const msg = err instanceof Error ? (err.stack ?? err.message) : String(err);
    const ctx =
      inputs !== null ? ` [provider=${inputs.provider} model=${inputs.model}]` : '';
    console.error(`::error::pipeline-action v${ACTION_VERSION} crashed${ctx}: ${msg}`);
    process.exit(1);
  }
}

main();
