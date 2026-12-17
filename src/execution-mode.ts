/**
 * Who runs the pipeline: the marketplace, or this GitHub runner.
 *
 * Until now there was only one answer — the runner. `runPipelineV2` executed
 * locally against the caller's own LLM key, so a workflow that installed a
 * pipeline from the marketplace never called
 * `POST /v1/pipelines/:id/invoke`. No execution on the server, no escrow, no
 * settlement: the author of the pipeline earned nothing, and the buyer paid the
 * model provider directly.
 *
 * The choice is carried by the keys, not by a flag, because the keys already say
 * it:
 *
 *   - `AGENTSMARKET_PRIVATE_KEY` → pay the server, the author gets paid;
 *   - a provider `*_API_KEY`     → run locally, you pay the tokens yourself.
 *
 * A separate `server_mode: true` boolean would be a fourth way to express the
 * same thing and would eventually disagree with the keys.
 */

import {
  PROVIDER_ENV_VARS,
  type ActionInputs,
  type ProviderName,
} from './inputs.js';
import { parseUsesEntry } from '@agentsmarket/pipeline-runtime';

/** Which executor the action will use. */
export type ExecutionMode = 'server' | 'local';

export interface ExecutionModeInput {
  /** Buyer identity for the marketplace. Null when the caller has none. */
  marketplaceKey: string | null | undefined;
  /** Provider key (explicit or from the provider's env var). Null when absent. */
  providerKey: string | null | undefined;
  /** `--mock` — a dry run must never spend money, so it always runs locally. */
  mock?: boolean;
  /** Selected primary provider, used only to name a key mismatch (#808, #810). */
  provider?: ProviderName;
  /** Provider env keys present where the inputs were read (#808, #810). */
  configuredProviders?: ReadonlyArray<ProviderName>;
}

export type ExecutionModeDecision =
  | { mode: ExecutionMode; reason: string }
  | { mode: null; error: string };

export function decideExecutionMode(input: ExecutionModeInput): ExecutionModeDecision {
  const hasMarketplace = typeof input.marketplaceKey === 'string' && input.marketplaceKey.length > 0;
  const hasProvider = typeof input.providerKey === 'string' && input.providerKey.length > 0;

  if (input.mock === true) {
    return {
      mode: 'local',
      reason: hasMarketplace
        ? 'mock run: a dry run must not spend money, so the server is not called'
        : 'mock run: no provider is called',
    };
  }

  if (hasMarketplace && hasProvider) {
    return {
      mode: null,
      error:
        'Both AGENTSMARKET_PRIVATE_KEY and a provider API key are set, so it is not ' +
        'clear who should pay. Drop the provider key to run on the marketplace (the ' +
        'pipeline author is paid), or drop AGENTSMARKET_PRIVATE_KEY to run locally ' +
        '(you pay the model tokens yourself).',
    };
  }

  if (hasMarketplace) {
    return {
      mode: 'server',
      reason: 'AGENTSMARKET_PRIVATE_KEY is set: the run is executed and billed by the marketplace',
    };
  }

  if (hasProvider) {
    return {
      mode: 'local',
      reason: 'a provider API key is set and no marketplace key: the run is executed on this runner',
    };
  }

  return {
    mode: null,
    error: noCredentialsError(input.provider, input.configuredProviders ?? []),
  };
}

function noCredentialsError(
  provider: ProviderName | undefined,
  configuredProviders: ReadonlyArray<ProviderName>,
): string {
  const marketplace =
    'or set AGENTSMARKET_PRIVATE_KEY to run on the marketplace (you pay the pipeline author and the marketplace).';
  if (configuredProviders.length === 0) {
    return (
      'No credentials for either execution path. Set AGENTSMARKET_PRIVATE_KEY to run on ' +
      'the marketplace (you pay the pipeline author and the marketplace), or set ' +
      'MINIMAX_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY / OPENROUTER_API_KEY / OPENCODE_API_KEY to run ' +
      'locally (you pay the model tokens yourself).'
    );
  }
  const envVars = configuredProviders.map((name) => PROVIDER_ENV_VARS[name]);
  if (provider !== undefined && !configuredProviders.includes(provider)) {
    const single = envVars.length === 1;
    return (
      `No credentials for either execution path. ${envVars.join(' / ')} ` +
      `${single ? 'is' : 'are'} set, but provider is '${provider}', which needs ` +
      `${PROVIDER_ENV_VARS[provider]}. Set provider: ${configuredProviders.join(' or ')} ` +
      `(or add ${PROVIDER_ENV_VARS[provider]}), ${marketplace}`
    );
  }
  return (
    `No credentials for either execution path. Provider API key env vars are set ` +
    `(${envVars.join(' / ')}), but no provider key was passed to decideExecutionMode. ` +
    `Pass providerKey, ${marketplace}`
  );
}

/**
 * The one place the key-bearing inputs become an execution-mode decision.
 * The entrypoint, `run()` and `buildExecutorDeps()` all call this, so the
 * provider-key lookup cannot drift between who pays, who runs and which
 * provider is wired (#797). `inputs.api_key` is already resolved by
 * `readInputs(env)`; re-reading `process.env` here could disagree with the
 * environment the inputs were parsed from (#802).
 */
export function resolveExecutionMode(
  inputs: Pick<
    ActionInputs,
    'agent_key' | 'api_key' | 'mock' | 'primary_provider' | 'configured_provider_keys'
  >,
): ExecutionModeDecision {
  return decideExecutionMode({
    marketplaceKey: inputs.agent_key,
    providerKey: inputs.api_key,
    mock: inputs.mock,
    provider: inputs.primary_provider,
    configuredProviders: inputs.configured_provider_keys,
  });
}

/**
 * May this run execute the pipeline's `shell:` stages?
 *
 * A `shell:` stage runs a command the pipeline author chose, on this runner,
 * with this runner's tokens, secrets and network. The author is a stranger
 * until the buyer reads the YAML, so the buyer — not the author, not the
 * action, not `allow_shell` being quietly true — has to consent.
 *
 *   - server mode: never. The server is not a command runner, and letting a
 *     marketplace flag reach it would turn hosting into arbitrary execution.
 *   - local mode: only with `allow_shell: true`.
 *
 * Returns the reason when the run may not proceed. Silently skipping the
 * stage instead would leave the pipeline reporting success on work it never
 * did, so both refusals are hard errors naming the stage and the command.
 */
type ConsentStage = { id?: string; shell?: unknown; uses?: unknown; loop?: { body?: unknown } };
type ShellRequirement = { id?: string; shell?: unknown; toolSkill?: string };

/**
 * Tool skills that drive the local shell executor. Keep in sync with the
 * runtime's tools that read `ctx.shell` (`audit_issues`, `agent_cli`).
 */
const SHELL_BACKED_TOOL_SKILLS: ReadonlySet<string> = new Set(['agent_cli', 'audit_issues']);

function shellToolSkill(stage: { uses?: unknown }): string | null {
  const uses =
    typeof stage.uses === 'string'
      ? [stage.uses]
      : Array.isArray(stage.uses)
        ? stage.uses
        : [];
  for (const entry of uses) {
    if (typeof entry !== 'string') continue;
    const { id } = parseUsesEntry(entry);
    if (SHELL_BACKED_TOOL_SKILLS.has(id)) return id;
  }
  return null;
}

export function checkShellConsent(input: {
  mode: ExecutionMode;
  pipelineName: string;
  allowShell: boolean;
  stages: ConsentStage[];
  /** Used to render the command; the runtime owns the parsing rules. */
  normalizeShell: (raw: unknown) => { cmd: string; args?: string[] } | null;
}): { ok: true } | { error: string } {
  const collectShellStages = (stages: ConsentStage[]): ShellRequirement[] => {
    const shellStages: ShellRequirement[] = [];
    for (const stage of stages) {
      if (stage.shell !== undefined && stage.shell !== null) {
        shellStages.push({ id: stage.id, shell: stage.shell });
      } else {
        const toolSkill = shellToolSkill(stage);
        if (toolSkill !== null) shellStages.push({ id: stage.id, toolSkill });
      }
      const body = stage.loop?.body;
      if (Array.isArray(body)) {
        shellStages.push(
          ...collectShellStages(
            body.filter(
              (entry): entry is ConsentStage =>
                typeof entry === 'object' && entry !== null,
            ),
          ),
        );
      }
    }
    return shellStages;
  };

  const first = collectShellStages(input.stages)[0];
  if (!first) return { ok: true };

  const stageId = first.id ?? '<no-id>';
  if (first.toolSkill !== undefined) {
    const skill = `\`tool:${first.toolSkill}\``;
    if (input.mode === 'server') {
      return {
        error:
          `pipeline "${input.pipelineName}" asks to use tool skill ${skill} (stage "${stageId}"), ` +
          'which drives the shell, but the server does not run commands. Run it locally instead: drop ' +
          'AGENTSMARKET_PRIVATE_KEY so the pipeline executes on your own runner.',
      };
    }
    if (!input.allowShell) {
      return {
        error:
          `pipeline "${input.pipelineName}" asks to use tool skill ${skill} (stage "${stageId}"), ` +
          'which runs commands on this runner. Set allow_shell: true if you trust the author — ' +
          'the command runs on this runner with its tokens, secrets and network.',
      };
    }
    return { ok: true };
  }
  const spec = input.normalizeShell(first.shell);
  const command = spec
    ? [spec.cmd, ...(spec.args ?? [])].join(' ')
    : String(first.shell).trim();

  if (input.mode === 'server') {
    return {
      error:
        `pipeline "${input.pipelineName}" asks to run \`${command}\` (stage "${stageId}"), ` +
        'but the server does not run commands. Run it locally instead: drop ' +
        'AGENTSMARKET_PRIVATE_KEY so the pipeline executes on your own runner.',
    };
  }
  if (!input.allowShell) {
    return {
      error:
        `pipeline "${input.pipelineName}" asks to run \`${command}\` (stage "${stageId}"). ` +
        'Set allow_shell: true if you trust the author — the command runs on this runner ' +
        'with its tokens, secrets and network.',
    };
  }
  return { ok: true };
}

/**
 * Which pipeline the marketplace should run.
 *
 * An explicit `name@version` pins; a bare `name` takes the newest published
 * version, which is `resolvePipelineId`'s own rule in the CLI — so the action
 * does not need its own version comparison, and cannot disagree with it.
 */
export function resolveServerSlug(
  explicit: string | null | undefined,
  specName: string | undefined,
): { slug: string } | { error: string } {
  const value = (explicit ?? '').trim();
  if (value.length > 0) return { slug: value };
  const name = (specName ?? '').trim();
  if (name.length > 0) return { slug: name };
  return {
    error:
      'Server mode needs to know which marketplace pipeline to run. Pass the `pipeline` ' +
      "input (e.g. `style-review` or `style-review@2.0.4`), or install the pipeline so its " +
      'pipeline.yaml is available and carries a `name:`.',
  };
}