/**
 * Action input parsing + validation.
 *
 * GitHub Actions injects each declared input as `INPUT_<UPPER_SNAKE>` env var,
 * always a string. Boolean toggles arrive as "true" or "false". Object inputs
 * come as JSON strings.
 *
 * Provider selection (v0.2.0): the `provider` input picks the LLM backend.
 * The API key resolves from the explicit `api_key` input first, then from
 * the provider-specific env var (MINIMAX_API_KEY / OPENAI_API_KEY /
 * ANTHROPIC_API_KEY / OPENROUTER_API_KEY).
 *
 * Context mode (v0.3.0 — TASKS row 90): the `context_mode` input declares how
 * much code context the LLM sees beyond the PR diff. The runtime does not
 * fetch that context yet, and the action no longer prices it: the cost output
 * reports the tokens actually spent (audit #326). The input is accepted and
 * carried to the executor deps so a runtime that learns to fetch the context
 * can price it then, from real tokens. The default is `diff` — the mode that
 * describes what happens today.
 *
 * Provider fallback (v0.4.0 — TASKS row 105): the action optionally chains a
 * secondary LLM provider that catches transient primary failures (429, 408,
 * 5xx). The new inputs are opt-in: when `fallback_provider` is empty OR the
 * corresponding API key is missing, the action degrades to primary-only and
 * preserves v0.3.x behaviour exactly. The documented default is
 * `fallback_provider='openai'` (see `action.yml`), but the runtime skips
 * wiring when `OPENAI_API_KEY` is unset so existing consumers that have
 * never configured OpenAI see no behaviour change.
 *
 * Output format (v0.4.0 — TASKS row 106): the `output_format` input picks
 * which downstream format to emit for findings, on top of the always-emitted
 * human-readable summary. `'summary'` (default) preserves v0.3.x behaviour —
 * only `findings_json` + `summary_only_findings_json` are emitted. `'sarif'`
 * additionally emits `findings_sarif` for upload to GitHub Code Scanning
 * via `github/codeql-action/upload-sarif@v3`.
 */

export type ProviderName = 'minimax' | 'openai' | 'anthropic' | 'openrouter' | 'opencode';

export const SUPPORTED_PROVIDERS: readonly ProviderName[] = [
  'minimax',
  'openai',
  'anthropic',
  'openrouter',
  'opencode',
];

export const DEFAULT_PROVIDER: ProviderName = 'minimax';

export const DEFAULT_FALLBACK_PROVIDER: ProviderName = 'openai';

export const PROVIDER_ENV_VARS: Record<ProviderName, string> = {
  minimax: 'MINIMAX_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  opencode: 'OPENCODE_API_KEY',
};

/** Provider env vars with a non-empty value in `env`. */
export function configuredProviderKeys(
  env: NodeJS.ProcessEnv = process.env,
): ProviderName[] {
  const names = Object.keys(PROVIDER_ENV_VARS) as ProviderName[];
  return names.filter((name) => {
    const value = env[PROVIDER_ENV_VARS[name]];
    return value !== undefined && value.length > 0;
  });
}

export type ContextMode = 'diff' | 'imports' | 'related' | 'full';

export const SUPPORTED_CONTEXT_MODES: readonly ContextMode[] = [
  'diff',
  'imports',
  'related',
  'full',
];

export const DEFAULT_CONTEXT_MODE: ContextMode = 'diff';

export type FallbackOnErrorMode = 'rate_limit' | 'timeout' | 'server_error' | 'any';

export const SUPPORTED_FALLBACK_ON_ERROR: readonly FallbackOnErrorMode[] = [
  'rate_limit',
  'timeout',
  'server_error',
  'any',
];

export const DEFAULT_FALLBACK_ON_ERROR_MODE: FallbackOnErrorMode = 'any';

/**
 * The per-provider default model: `fallback_model` when unset, and the
 * primary model when only `primary_provider`/`provider` is chosen (#876).
 * One global default was the bug (#652): an openai fallback was rejected by
 * its own allowlist and silently dropped.
 */
export const DEFAULT_FALLBACK_MODELS: Record<ProviderName, string> = {
  minimax: 'MiniMax-M3',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-20241022',
  openrouter: 'openai/gpt-4o-mini',
  opencode: 'deepseek-v4.1-flash',
};

export const DEFAULT_FALLBACK_MODEL = DEFAULT_FALLBACK_MODELS.openai;

export type WebhookFormat = 'slack' | 'discord' | 'teams' | 'auto' | 'custom';

export const SUPPORTED_WEBHOOK_FORMATS: readonly WebhookFormat[] = [
  'slack',
  'discord',
  'teams',
  'auto',
  'custom',
];

export const DEFAULT_WEBHOOK_FORMAT: WebhookFormat = 'auto';

export function normalizeWebhookFormat(raw: string | null | undefined): WebhookFormat {
  if (raw === undefined || raw === null) return DEFAULT_WEBHOOK_FORMAT;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '') return DEFAULT_WEBHOOK_FORMAT;
  if ((SUPPORTED_WEBHOOK_FORMATS as readonly string[]).includes(normalized)) {
    return normalized as WebhookFormat;
  }
  throw new Error(
    `Unsupported webhook_format '${raw}'. ` +
      `Supported values: ${SUPPORTED_WEBHOOK_FORMATS.join(', ')}. ` +
      `Drop the input to use the default ('${DEFAULT_WEBHOOK_FORMAT}').`,
  );
}

/**
 * Output format (v0.4.0 — TASKS row 106). `'summary'` preserves v0.3.x
 * behaviour (only the human-readable JSON outputs). `'sarif'` additionally
 * emits a SARIF 2.1.0 document for upload to GitHub Code Scanning.
 *
 * Additive only — the summary outputs ALWAYS fire regardless of this input,
 * so v0.3.x consumers see no change unless they opt in.
 */
export type OutputFormat = 'summary' | 'sarif';

export const SUPPORTED_OUTPUT_FORMATS: readonly OutputFormat[] = ['summary', 'sarif'];

export const DEFAULT_OUTPUT_FORMAT: OutputFormat = 'summary';

export interface ActionInputs {
  api_key: string | null;
  provider: ProviderName;
  pipeline_file: string | null;
  pipeline_yaml: string | null;
  /** Marketplace slug for server mode: `name` or `name@version`. */
  pipeline: string | null;
  /** Buyer identity for the marketplace; falls back to AGENTSMARKET_PRIVATE_KEY. */
  agent_key: string | null;
  model: string;
  inputs_json: string | null;
  mock: boolean;
  context_mode: ContextMode;

  /**
   * v0.4.9 — consent to run a pipeline's `shell:` stages on this runner.
   *
   * A `shell:` stage executes an arbitrary command chosen by the pipeline
   * author, with this runner's tokens, secrets and network. It is visible in
   * the YAML before the pipeline is installed, so the buyer can read it — but
   * only the buyer can say yes, hence an explicit opt-in defaulting to false.
   */
  allow_shell: boolean;

  primary_provider: ProviderName;
  primary_model: string;
  /**
   * Provider env vars that were non-empty in the environment `readInputs` saw.
   * Diagnostic only: lets execution-mode name the key that is present when the
   * selected primary provider's key is missing (#810).
   */
  configured_provider_keys?: ProviderName[];
  /**
   * OpenRouter price-list key resolved from the same environment `readInputs`
   * parsed (#871). Null when none was configured.
   */
  openrouter_api_key?: string | null;
  /**
   * Key the fallback provider resolved to in the environment `readInputs`
   * parsed (#882). Null when fallback is disabled or its key was absent.
   */
  fallback_api_key?: string | null;
  fallback_provider: ProviderName | null;
  fallback_model: string;
  fallback_on_error: FallbackOnErrorMode;

  webhook_url: string | null;
  webhook_format: WebhookFormat;

  output_format: OutputFormat;
}

const DEFAULT_MODEL = 'MiniMax-M3';

function readEnvBool(
  name: string,
  fallback: boolean,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  return /^(true|1|yes|on)$/i.test(raw.trim());
}

function readEnvString(
  name: string,
  fallback: string | null,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  return raw;
}

export function normalizeProvider(raw: string, model: string): ProviderName {
  const normalized = raw.trim().toLowerCase();
  if ((SUPPORTED_PROVIDERS as readonly string[]).includes(normalized)) {
    return normalized as ProviderName;
  }
  throw new Error(
    `Unsupported provider '${raw}' (model '${model}'). ` +
      `Supported providers: ${SUPPORTED_PROVIDERS.join(', ')}. ` +
      `Set 'provider' to one of these or drop the input (default '${DEFAULT_PROVIDER}').`,
  );
}

export function normalizeFallbackOnError(raw: string | null | undefined): FallbackOnErrorMode {
  if (raw === undefined || raw === null) return DEFAULT_FALLBACK_ON_ERROR_MODE;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '') return DEFAULT_FALLBACK_ON_ERROR_MODE;
  if ((SUPPORTED_FALLBACK_ON_ERROR as readonly string[]).includes(normalized)) {
    return normalized as FallbackOnErrorMode;
  }
  throw new Error(
    `Unsupported fallback_on_error '${raw}'. ` +
      `Supported values: ${SUPPORTED_FALLBACK_ON_ERROR.join(', ')}. ` +
      `Drop the input to use the default ('${DEFAULT_FALLBACK_ON_ERROR_MODE}').`,
  );
}

export function normalizeContextMode(raw: string | null | undefined): ContextMode {
  if (raw === undefined || raw === null) return DEFAULT_CONTEXT_MODE;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '') return DEFAULT_CONTEXT_MODE;
  if ((SUPPORTED_CONTEXT_MODES as readonly string[]).includes(normalized)) {
    return normalized as ContextMode;
  }
  throw new Error(
    `Unsupported context_mode '${raw}'. ` +
      `Supported values: ${SUPPORTED_CONTEXT_MODES.join(', ')}. ` +
      `Drop the input to use the default ('${DEFAULT_CONTEXT_MODE}').`,
  );
}

export function normalizeOutputFormat(raw: string | null | undefined): OutputFormat {
  if (raw === undefined || raw === null) return DEFAULT_OUTPUT_FORMAT;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '') return DEFAULT_OUTPUT_FORMAT;
  if ((SUPPORTED_OUTPUT_FORMATS as readonly string[]).includes(normalized)) {
    return normalized as OutputFormat;
  }
  throw new Error(
    `Unsupported output_format '${raw}'. ` +
      `Supported values: ${SUPPORTED_OUTPUT_FORMATS.join(', ')}. ` +
      `Drop the input to use the default ('${DEFAULT_OUTPUT_FORMAT}').`,
  );
}

/**
 * The key a provider runs with.
 *
 * The explicit `api_key` input belongs to the run's primary provider; it is
 * not a key every provider may reuse. `readInputs` asks this function whether
 * a fallback is configured, and `buildExecutorDeps` asks it which key to
 * install — one rule, so the gate and the wiring cannot disagree (#509).
 */
export function resolveProviderKey(
  explicitKey: string | null,
  provider: ProviderName,
  keyOwner: ProviderName,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  // Two providers can share an env var (none do today); when they do, the
  // explicit key is theirs. Otherwise the key is the owner's alone.
  if (
    explicitKey &&
    explicitKey.length > 0 &&
    PROVIDER_ENV_VARS[provider] === PROVIDER_ENV_VARS[keyOwner]
  ) {
    return explicitKey;
  }
  const fromEnv = env[PROVIDER_ENV_VARS[provider]];
  return fromEnv && fromEnv.length > 0 ? fromEnv : null;
}

export function resolveApiKeyForProvider(
  explicitKey: string | null,
  provider: ProviderName,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  // The primary provider owns the explicit key, so it always wins there.
  return resolveProviderKey(explicitKey, provider, provider, env);
}

export function resolveFallback(
  rawProvider: string | null,
  rawModel: string | null,
  fallbackOnError: FallbackOnErrorMode | string | null | undefined,
  explicitKey: string | null,
  primaryProvider: ProviderName,
  primaryModel: string,
  env: NodeJS.ProcessEnv = process.env,
): {
  provider: ProviderName | null;
  model: string;
  fallback_on_error: FallbackOnErrorMode;
  /** The key the gate resolved for the fallback, for the wiring (#889). */
  key: string | null;
} {
  const fallbackOnErrorResolved = normalizeFallbackOnError(fallbackOnError);
  const providerRaw = (rawProvider ?? '').trim();
  if (providerRaw === '') {
    return { provider: null, model: '', fallback_on_error: fallbackOnErrorResolved, key: null };
  }
  let normalized: ProviderName;
  try {
    normalized = normalizeProvider(providerRaw, rawModel ?? '');
  } catch (e) {
    // The model is half of the check normalizeProvider runs, so it belongs in
    // the message; the original error rides along as the cause so the stack
    // points at the normalization that failed (#512).
    const fallbackModel = (rawModel ?? '').trim();
    throw new Error(
      `Unsupported fallback_provider '${providerRaw}'` +
        `${fallbackModel ? ` (fallback_model '${fallbackModel}')` : ''}. ` +
        `Supported providers: ${SUPPORTED_PROVIDERS.join(', ')}. ` +
        `Drop the input to disable fallback.`,
      { cause: e },
    );
  }
  // A same-provider retry shares the key and its 429 quota, so it only helps
  // when it changes the model. The manifest's default `fallback_provider:
  // openai` lands here on an openai-primary run; if the resolved model is the
  // primary's own, the retry would fail identically and turn one clear error
  // into "both providers failed" (#684). The provider's documented default
  // still counts when it differs (#691), and an explicit `fallback_model`
  // that differs is the same legitimate option (#676).
  const requested = (rawModel ?? '').trim();
  const model = requested.length > 0 ? requested : DEFAULT_FALLBACK_MODELS[normalized];
  if (normalized === primaryProvider && model === primaryModel.trim()) {
    return { provider: null, model: '', fallback_on_error: fallbackOnErrorResolved, key: null };
  }
  const key = resolveProviderKey(explicitKey, normalized, primaryProvider, env);
  if (!key) {
    return { provider: null, model: '', fallback_on_error: fallbackOnErrorResolved, key: null };
  }
  return {
    provider: normalized,
    model,
    fallback_on_error: fallbackOnErrorResolved,
    key,
  };
}

/**
 * The buyer's marketplace identity.
 *
 * The `agent_key` input wins; `AGENTSMARKET_PRIVATE_KEY` in the environment is
 * the same thing and is how a workflow usually supplies it. Whitespace is not a
 * key — a secret that resolved to a newline would otherwise read as "a key is
 * present" and switch the run into a paid server execution that then fails.
 */
export function resolveMarketplaceKey(
  explicit: string | null,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const candidates = [explicit, env.AGENTSMARKET_PRIVATE_KEY];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) return c.trim();
  }
  return null;
}

export function readInputs(env: NodeJS.ProcessEnv = process.env): ActionInputs {
  const rawModel = readEnvString('INPUT_MODEL', null, env);
  const provider = normalizeProvider(
    readEnvString('INPUT_PROVIDER', DEFAULT_PROVIDER, env) ?? DEFAULT_PROVIDER,
    rawModel ?? DEFAULT_MODEL,
  );
  const trimmedModel = rawModel?.trim() ?? '';
  const model =
    trimmedModel.length > 0 ? trimmedModel : DEFAULT_FALLBACK_MODELS[provider];

  const rawPrimaryProvider = readEnvString('INPUT_PRIMARY_PROVIDER', null, env);
  const rawPrimaryModel = readEnvString('INPUT_PRIMARY_MODEL', null, env);
  const primaryProvider = rawPrimaryProvider
    ? normalizeProvider(rawPrimaryProvider, rawPrimaryModel ?? model)
    : provider;
  const trimmedPrimaryModel = rawPrimaryModel?.trim();
  const primaryModel =
    trimmedPrimaryModel && trimmedPrimaryModel.length > 0
      ? trimmedPrimaryModel
      : trimmedModel.length > 0
        ? trimmedModel
        : DEFAULT_FALLBACK_MODELS[primaryProvider];

  const rawFallbackProvider = readEnvString('INPUT_FALLBACK_PROVIDER', null, env);
  const rawFallbackModel = readEnvString('INPUT_FALLBACK_MODEL', null, env);
  const explicitKey = readEnvString('INPUT_API_KEY', null, env);
  const fallbackResolved = resolveFallback(
    rawFallbackProvider,
    rawFallbackModel,
    env.INPUT_FALLBACK_ON_ERROR,
    explicitKey,
    primaryProvider,
    primaryModel,
    env,
  );

  const apiKey = resolveApiKeyForProvider(
    explicitKey,
    primaryProvider,
    env,
  );

  return {
    api_key: apiKey,
    // `provider`/`model` are the v0.3.x names of `primary_provider`/
    // `primary_model`. `buildExecutorDeps` runs the primary pair, while the
    // banner, the step summary and AGENTSMARKET_PROVIDER read this pair (#513):
    // when they disagreed, a run could call OpenAI and report minimax, and a
    // stage reading ${AGENTSMARKET_PROVIDER} named a provider that never ran.
    // The names stay, the values do not diverge.
    provider: primaryProvider,
    pipeline_file: readEnvString('INPUT_PIPELINE_FILE', null, env),
    pipeline_yaml: readEnvString('INPUT_PIPELINE_YAML', null, env),
    pipeline: readEnvString('INPUT_PIPELINE', null, env),
    agent_key: resolveMarketplaceKey(readEnvString('INPUT_AGENT_KEY', null, env), env),
    model: primaryModel,
    inputs_json: readEnvString('INPUT_INPUTS_JSON', null, env),
    mock: readEnvBool('INPUT_MOCK', false, env),
    context_mode: normalizeContextMode(env.INPUT_CONTEXT_MODE),
    allow_shell: readEnvBool('INPUT_ALLOW_SHELL', false, env),

    primary_provider: primaryProvider,
    primary_model: primaryModel,
    configured_provider_keys: configuredProviderKeys(env),
    openrouter_api_key: resolveProviderKey(explicitKey, 'openrouter', primaryProvider, env),
    fallback_api_key: fallbackResolved.key,
    fallback_provider: fallbackResolved.provider,
    fallback_model: fallbackResolved.model,
    fallback_on_error: fallbackResolved.fallback_on_error,

    webhook_url: readEnvString('INPUT_WEBHOOK_URL', null, env),
    webhook_format: normalizeWebhookFormat(env.INPUT_WEBHOOK_FORMAT ?? null),

    output_format: normalizeOutputFormat(env.INPUT_OUTPUT_FORMAT),
  };
}
