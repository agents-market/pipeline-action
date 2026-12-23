/**
 * Build a StageExecutorDeps for runPipelineV2 from action params.
 *
 * Provider selection (v0.2.0): the `provider` action input is the source of
 * truth — no more model-name sniffing.
 *   - mock=true         -> MockProvider (no real API)
 *   - provider=minimax  -> MiniMaxProvider (default)
 *   - provider=openai   -> OpenAIChatProvider
 *   - provider=anthropic -> AnthropicProvider
 *   - provider=openrouter -> OpenRouterProvider (multi-model gateway)
 *   - provider=opencode   -> OpenAIChatProvider against the OpenCode Go gateway
 *
 * Every failure path names the provider + model + expected env var so a red
 * CI step is debuggable without opening the source.
 *
 * Provider fallback (v0.4.0 — TASKS row 105): when `inputs.fallback_provider`
 * is configured AND its API key is available, the primary provider is
 * wrapped in a `FallbackProvider` that catches transient errors (429, 408,
 * 5xx) and retries the same prompt on the fallback. The wrapper exposes
 * `provider_used` + per-provider cost, which `run.ts` reads after the
 * pipeline completes and writes as action outputs.
 *
 * When fallback is disabled (empty `fallback_provider` OR no matching API
 * key), the primary is used directly — `buildExecutorDeps` returns the
 * same shape v0.3.x consumers expect.
 *
 * fetchSkill returns null for marketplace skills: they ship in R12.2-R12.4.
 * Pipelines that depend on `uses:` stages will surface "skill not found" errors
 * verbatim in $GITHUB_STEP_SUMMARY so users can identify missing pieces.
 * Tool skills are the exception — they have no marketplace row and the handler
 * is in this runner, so they are answered here.
 */

import {
  MiniMaxProvider,
  OpenRouterProvider,
  OpenAIChatProvider,
  AnthropicProvider,
  MiniMaxPricingResolver,
  OpenRouterPricingResolver,
  OpenCodePricingResolver,
  StaticPricingResolver,
  CompositePricingResolver,
  createModelResolver,
  getProvider,
  LLMProviderRegistry,
  NodeShellExecutor,
  mockStageAnswer,
  isToolSkill,
  HTTP_ALLOWED_HOSTS,
  type LLMProvider,
  type GenerateResult,
  type TokenUsage,
  type StageExecutorDeps,
  type PricingResolver,
  type PricingEntry,
  type TokenUsage as _TokenUsageAlias,
} from '@agentsmarket/pipeline-runtime';

import { randomUUID } from 'node:crypto';

import type { ActionParams } from './action-params.js';
import {
  PROVIDER_ENV_VARS,
  type ProviderName,
  type ContextMode,
} from './inputs.js';
import { resolveExecutionMode } from './execution-mode.js';
import { warning } from './streaming.js';
import {
  FallbackProvider,
  type MicroUsdcPricer,
} from './fallback.js';

class MockProvider implements LLMProvider {
  readonly name = 'mock';
  readonly models = ['mock'] as const;
  readonly simpleModel = 'mock';
  readonly complexModel = 'mock';

  supports(model: string): boolean {
    return (this.models as readonly string[]).includes(model);
  }

  async generateText(prompt: string, opts?: unknown): Promise<GenerateResult> {
    // One mock answer for every path that runs a pipeline without a model
    // (the runtime's `mockStageAnswer`): the schema first, then the fields,
    // then a placeholder. The echo this replaced was never JSON, and every
    // published spec answers in `structured_json` — so `mock: true` could
    // not run a single one of them.
    const o = opts as { outputFormat?: string; fields?: string[]; outputSchema?: unknown } | undefined;
    const structured = mockStageAnswer({
      outputFormat: o?.outputFormat,
      fields: o?.fields,
      outputSchema: o?.outputSchema,
    });
    if (structured !== undefined) {
      return {
        text: structured,
        usage: { inputTokens: prompt.length, outputTokens: 50 } as TokenUsage,
      };
    }
    return {
      text: `[mock pipeline-action] echo: ${prompt.slice(0, 180)}`,
      usage: { inputTokens: prompt.length, outputTokens: 50 } as TokenUsage,
    };
  }

  /**
   * The answer comes from `generateText`, so it is the same answer the stage
   * would have got from a model — a JSON object that satisfies the schema.
   *
   * The old mock always answered `{mock_response: …}`, on the grounds that a
   * mock must not invent a value that validates: a dry run would then prove
   * nothing. That is true of the *check*, not of the *answer* — the check
   * still runs, and the mock answer satisfies the schema by construction.
   */
  async generateJson<T>(prompt: string, _schema: unknown, opts?: unknown): Promise<T> {
    const { text } = await this.generateText(prompt, opts);
    try {
      return JSON.parse(text) as T;
    } catch {
      return { mock_response: text } as T;
    }
  }
}

/**
 * Anthropic's per-million-token prices for the models the provider registry
 * accepts. The action cannot price these from the OpenRouter catalogue: that
 * catalogue's Anthropic ids use dotted names and no longer include the Claude
 * 3 family, so every Anthropic model id missed and the composite fell through
 * to zero (#732).
 */
const ANTHROPIC_PRICING: Record<string, PricingEntry> = {
  'claude-3-5-sonnet-20241022': { input: 3, output: 15 },
  'claude-3-5-haiku-20241022': { input: 0.8, output: 4 },
  'claude-3-opus-20240229': { input: 15, output: 75 },
  'claude-3-sonnet-20240229': { input: 3, output: 15 },
  'claude-3-haiku-20240307': { input: 0.25, output: 1.25 },
};

const zeroPricing: PricingResolver = {
  async resolveCostMicroUsdc(_model: string, _usage: _TokenUsageAlias): Promise<number> {
    return 0;
  },
  async resolveCostUsd(_model: string, _usage: _TokenUsageAlias): Promise<number> {
    return 0;
  },
};

function missingKeyError(
  provider: ProviderName,
  model: string,
  configured: ReadonlyArray<ProviderName>,
): Error {
  const envVar = PROVIDER_ENV_VARS[provider];
  const hint =
    configured.length > 0
      ? ` Note: API keys are currently set for: ${configured
          .map((name) => `${name} (${PROVIDER_ENV_VARS[name]})`)
          .join(', ')} — none for '${provider}' (${envVar}). ` +
        `Either switch 'provider' to one of those or add the ${envVar} secret.`
      : ` No provider API keys found in env at all.`;
  return new Error(
    `Provider '${provider}' (model '${model}') requires an API key: ` +
      `set the 'api_key' action input or the ${envVar} env var (GitHub secret).${hint}`,
  );
}

function suggestProviderForModel(model: string): string | null {
  const m = model.toLowerCase();
  if (m.includes('gpt') || m.startsWith('o1')) return 'openai (or openrouter for gateway routing)';
  if (m.includes('claude')) return 'anthropic (or openrouter for gateway routing)';
  if (m.includes('minimax')) return 'minimax';
  if (m.includes('mistral') || m.includes('llama')) return 'openrouter';
  if (m.startsWith('openai/') || m.startsWith('anthropic/')) return 'openrouter';
  return null;
}

function pickProvider(
  providerName: ProviderName,
  modelName: string,
  apiKey: string | null,
  configuredProviders: ReadonlyArray<ProviderName>,
): LLMProvider {
  if (!apiKey) {
    throw missingKeyError(providerName, modelName, configuredProviders);
  }
  let provider: LLMProvider;
  switch (providerName) {
    case 'minimax':
      provider = new MiniMaxProvider({ apiKey });
      break;
    case 'openai':
      provider = new OpenAIChatProvider({ apiKey });
      break;
    case 'anthropic':
      provider = new AnthropicProvider({ apiKey });
      break;
    case 'openrouter':
      provider = new OpenRouterProvider({ apiKey });
      break;
    case 'opencode':
      // Same wire protocol as OpenAI, another gateway. The session header is
      // what the gateway routes on; one action run is one conversation.
      provider = new OpenAIChatProvider({
        apiKey,
        baseURL: getProvider('opencode')?.baseUrl,
        name: 'opencode',
        defaultHeaders: {
          'x-opencode-session': process.env.OPENCODE_SESSION_ID || `ses_${randomUUID()}`,
        },
      });
      break;
  }
  if (!provider.supports(modelName)) {
    const available = provider.models.join(', ');
    const suggestion = suggestProviderForModel(modelName);
    throw new Error(
      `Provider '${providerName}' does not support model '${modelName}'. ` +
        `Supported models for ${providerName}: ${available}.` +
        (suggestion ? ` Hint: model '${modelName}' looks like it belongs to ${suggestion}.` : ''),
    );
  }
  return provider;
}

function buildRuntimePricing(
  provider: ProviderName,
  apiKey: string | null,
  openrouterApiKey: string | null,
): PricingResolver {
  // Only an OpenRouter key may reach openrouter.ai. The composite used to get
  // the primary provider's key, so a MiniMax or Anthropic secret was sent as a
  // Bearer token to an unrelated third party whenever the MiniMax table missed
  // the model. The price-list key comes from the inputs parsed out of the same
  // environment (#871), never from a fresh process.env read. Without an
  // OpenRouter key the price list is read anonymously — the endpoint is public.
  const openRouterKey = provider === 'openrouter' ? apiKey : openrouterApiKey;
  if (!apiKey && !openRouterKey) return zeroPricing;
  return new CompositePricingResolver([
    new MiniMaxPricingResolver(),
    new StaticPricingResolver(ANTHROPIC_PRICING),
    new OpenRouterPricingResolver(openRouterKey ? { apiKey: openRouterKey } : {}),
    // The OpenCode Go gateway is a declared provider; without its catalogue
    // every opencode run priced at zero (#636).
    new OpenCodePricingResolver(),
    zeroPricing,
  ]);
}

function asMicroPricer(resolver: PricingResolver, defaultProvider?: ProviderName): MicroUsdcPricer {
  return {
    // The wrapper passes the owning provider per call so one shared resolver
    // can price both roles without baking either role's id mapping into the
    // view (#954). `defaultProvider` keeps direct two-argument callers on the
    // role the view was built for.
    resolveCostMicroUsdc: (model, usage, provider = defaultProvider) =>
      resolver.resolveCostMicroUsdc(provider ? pricingModel(provider, model) : model, usage),
  };
}

/**
 * A resolver that names the primary provider's models the way its price list
 * does, for the runtime's own accounting as well as the wrapper (#634).
 */
function providerPricing(resolver: PricingResolver, provider: ProviderName): PricingResolver {
  return {
    resolveCostMicroUsdc: (model, usage) =>
      resolver.resolveCostMicroUsdc(pricingModel(provider, model), usage),
    resolveCostUsd: (model, usage) => resolver.resolveCostUsd(pricingModel(provider, model), usage),
  };
}

/**
 * The id a price list knows for a provider's bare model.
 *
 * The OpenRouter table keys OpenAI models by gateway id
 * (`openai/gpt-4o-mini`); the provider's model id is bare, which that table
 * does not know. Anthropic models are priced from the Anthropic table by
 * their bare id instead — the OpenRouter catalogue has no Claude 3 ids
 * (#732). MiniMax and OpenCode tables are bare and an OpenRouter model is
 * already namespaced, so neither gets a prefix.
 */
export function pricingModel(provider: string, model: string): string {
  if (provider !== 'openai') return model;
  return model.includes('/') ? model : `openai/${model}`;
}

/**
 * Stand-in for the local provider on the marketplace execution path.
 *
 * `pickProvider` throws when there is no API key, which is correct for a local
 * run — but the marketplace path has no provider key by design, because the
 * server holds it. It also must not fall back to a mock: that would let a
 * wiring mistake pass silently and post invented findings as if a model had
 * produced them. Every call throws instead.
 */
function marketplaceOnlyProvider(providerName: string, modelName: string): LLMProvider {
  const refuse = (): never => {
    throw new Error(
      `internal error: the marketplace execution path tried to call the local ` +
      `${providerName} provider. No pipeline stage should run locally when ` +
      `AGENTSMARKET_PRIVATE_KEY is set.`,
    );
  };
  return {
    name: providerName,
    models: [modelName],
    simpleModel: modelName,
    complexModel: modelName,
    supports: () => true,
    generateText: refuse,
    generateJson: refuse,
  };
}

/**
 * Where this run happens.
 *
 * The same `resolveExecutionMode` the run loop and entrypoint use, over the
 * same inputs, so the deps can never claim "local" for a run the loop then
 * executes on the marketplace. `null` means undecidable — no local capability
 * either.
 */
export function localRunSelected(params: ActionParams): boolean {
  return resolveExecutionMode(params.inputs).mode === 'local';
}

export async function buildExecutorDeps(params: ActionParams): Promise<StageExecutorDeps> {
  const apiKey = params.inputs.api_key;
  const primaryProviderName = params.inputs.primary_provider;
  const primaryModel = params.inputs.primary_model;
  const configuredProviders = params.inputs.configured_provider_keys ?? [];
  const isLocal = localRunSelected(params);

  const primary: LLMProvider = params.inputs.mock
    ? new MockProvider()
    : apiKey
      ? pickProvider(primaryProviderName, primaryModel, apiKey, configuredProviders)
      : params.inputs.agent_key
        ? marketplaceOnlyProvider(primaryProviderName, primaryModel)
        : pickProvider(primaryProviderName, primaryModel, apiKey, configuredProviders);

  // One catalogue instance for the whole run: the wrappers' resolver caches
  // in instance fields, so rebuilding it for the wrapper and deps.pricing
  // fetched the OpenRouter/OpenCode price lists twice (#721).
  const runtimePricing = buildRuntimePricing(
    primaryProviderName,
    apiKey,
    params.inputs.openrouter_api_key ?? null,
  );

  let effectiveProvider: LLMProvider = primary;
  let fallbackProvider: LLMProvider | null = null;
  if (!params.inputs.mock && params.inputs.fallback_provider) {
    const fallbackName = params.inputs.fallback_provider;
    const fallbackModel = params.inputs.fallback_model;
    // The key was resolved by `readInputs` against the same environment its
    // gate used, so wiring and gate cannot disagree (#509, #882).
    const fallbackKey = params.inputs.fallback_api_key ?? null;
    if (fallbackKey) {
      try {
        fallbackProvider = pickProvider(fallbackName, fallbackModel, fallbackKey, configuredProviders);
      } catch (err) {
        // A fallback that does not exist must SAY so. The error used to be
        // swallowed into `fallback = null`, so the run had no fallback and no
        // message — the pipeline simply died on the primary's error, and the
        // configuration mistake was invisible. `warning()` is a
        // `::warning::` workflow command, so the UI annotates it; a plain
        // console.warn left it in a log scroll and the run stayed green (#651).
        warning(
          `[fallback] disabled: ${String((err as Error)?.message ?? err).replace(/\s+/g, ' ')}`,
        );
      }
      effectiveProvider = new FallbackProvider(primary, fallbackProvider, {
        hasFallback: true,
        fallbackOnError: params.inputs.fallback_on_error,
        // Both views share the one resolver above so the price catalogues are
        // fetched once (#821). The wrapper passes each call's owning provider
        // to the view, so primary and fallback ids never cross mappings (#954).
        pricing: asMicroPricer(runtimePricing, primaryProviderName),
        fallbackPricing: asMicroPricer(runtimePricing, fallbackName),
        // The validated model is what an automatic retry sends; the stage's
        // model is the primary's and can 404 on a gateway that claims every
        // id (#661, #669). A stage naming the fallback keeps its own model.
        fallbackModel,
        // The resolver's agent default: the id a stage without `model:` gets,
        // which is what "inherited" has to recognise (#682).
        primaryModel,
      });
    }
  }

  const provider = effectiveProvider;
  // The registry must know BOTH providers by their own names: the wrapper
  // answers to the primary's name, and a stage that names the fallback
  // provider ('provider: ${input.provider}' = openai) has to find it. The
  // fallback entry is the wrapper's view, not the raw provider — a raw one
  // would spend tokens the wrapper never sees, and the per-provider cost
  // outputs would stop adding up to the run's total (#603, #617). A
  // same-provider fallback has no distinct name to register: it is a retry
  // only, and the wrapper does not claim its models (#683).
  const fallbackView = provider instanceof FallbackProvider ? provider.fallbackView : null;
  const registry = new LLMProviderRegistry([
    provider,
    ...(fallbackView && fallbackView.name !== provider.name ? [fallbackView] : []),
  ]);

  const pricing = providerPricing(runtimePricing, primaryProviderName);

  const deps: StageExecutorDeps & { context_mode: ContextMode } = {
    provider,
    registry,
    pricing,
    // A mock run calls the mock, whatever the stage declares. A stage that
    // names a provider is resolved against the registry, and the registry
    // holds only 'mock' — so a mock run of a real spec died with "Provider
    // 'minimax' is not registered. Available providers: mock". The CLI does
    // the same for its --mock.
    forceMock: params.inputs.mock,
    modelResolver: createModelResolver({ agentDefault: primaryModel }),
    fetchSkill: async (skillId: string) => {
      // Tool skills are runtime-native (real HTTP, no LLM) and have no row in
      // the marketplace. The runtime fetches the skill BEFORE it can check
      // whether it is a tool, so without this short-circuit every tool stage
      // died as "references missing skill" — the same trap the CLI and the
      // server had already closed.
      if (isToolSkill(skillId)) {
        return {
          id: skillId,
          name: skillId,
          version: '1.0.0',
          full_md: '',
          description: `Tool skill (runtime-native, no LLM): ${skillId}`,
          preferred_model: 'MiniMax-M3',
          is_private: 0,
          granted_to: '[]',
        };
      }
      return null;
    },
    // A local run has no grant store, so the allowlist comes from the
    // runner's own environment — where the server takes it from the buyer's
    // grant. Only the allowlist travels: a tool stage may hold a policy and
    // never a credential, and that rule is the runtime's on every host.
    grantedSecrets: { [HTTP_ALLOWED_HOSTS]: process.env[HTTP_ALLOWED_HOSTS] ?? '' },
    getCurrentAgentId: () => '0xaction-runner',
    getPipelineAuthorId: () => '0xaction-runner',
    // A local run really is local: working_dir is honoured and `shell:` stages
    // have a runner. The marketplace path keeps none of that — the server
    // executes, and refuses shell itself.
    isLocal,
    ...(isLocal ? { shellExecutor: new NodeShellExecutor() } : {}),
    context_mode: params.inputs.context_mode,
  };
  return deps;
}
