/**
 * Execute a pipeline on the marketplace, by delegating to the CLI.
 *
 * Why delegate instead of reimplementing: the CLI already does the parts that
 * are easy to get subtly wrong — resolve the slug (newest version when none is
 * pinned), take the 402 challenge, sign the EIP-2612 permit with the buyer's
 * key, retry with payment — and every one of those has already been wrong at
 * least once in this repository's history. A second implementation inside the
 * action would be a second copy of the payment path, and the copy would not get
 * the fixes.
 *
 * The CLI is pinned to the exact version tested with this action: the child
 * receives the buyer's spendable key, so an arbitrary future publish must not
 * opt itself in. A CLI security release reaches users through an explicit bump
 * of CLI_PACKAGE in a new action release; AGENTSMARKET_CLI overrides the pin
 * for a runner that needs a build the action does not pin yet.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * npm package spec — pinned to the version this action was tested against.
 *
 * The package is `@agentsmarket/cli`. Not `agentsmarket` (no such package) and
 * not `agentsmarket/cli` (a scope needs the `@`; npx fails with enoent). The
 * exact pin keeps the buyer's key out of an unreleased future build (#745);
 * bump this line in the release that adopts a new CLI.
 */
export const CLI_PACKAGE = '@agentsmarket/cli@0.36.0';

/** Environment variable that overrides how the CLI is invoked. */
export const CLI_OVERRIDE_ENV = 'AGENTSMARKET_CLI';

export interface CliInvocation { command: string; prefix: string[] }

/**
 * How to start the CLI: `AGENTSMARKET_CLI` when the step sets it, else npx at
 * the pinned version.
 *
 * The override is how a runner — and the live check — can point at a build
 * that is newer than the pinned release or lives outside npm.
 */
export function resolveCliInvocation(override: string | null | undefined): CliInvocation {
  const explicit = (override ?? '').trim();
  if (explicit.length > 0) {
    // A bare `node /path/x.js` and `npx --yes pkg` both arrive as one string.
    const parts = explicit.split(/\s+/);
    return { command: parts[0]!, prefix: parts.slice(1) };
  }
  return { command: 'npx', prefix: ['--yes', CLI_PACKAGE] };
}

export const DEFAULT_SERVER_TIMEOUT_MS = 15 * 60_000;

export interface ServerRunOptions {
  /** Marketplace name, optionally `name@version`. Bare name takes the newest. */
  slug: string;
  inputs: Record<string, unknown>;
  /** Buyer identity. Signs the permit and pays. */
  privateKey: string;
  /** Overrides the API host; defaults to whatever the CLI is configured with. */
  baseUrl?: string | null;
  timeoutMs?: number;
  notice?: (message: string) => void;
  /** Overrides how the CLI is started; defaults to the resolution chain. */
  cliCommand?: string | null;
  /** Seam for tests. Defaults to `npx --yes <CLI_PACKAGE>`. */
  exec?: typeof execFileAsync;
}

export interface ServerStageTiming {
  id: string;
  ms: number;
  costMicroUsdc: number;
  /** The runtime reports it; empty when an older server omits it. */
  model: string;
}

export interface ServerRunResult {
  outputs: Record<string, unknown>;
  stageTimings: ServerStageTiming[];
  /** Micro-USDC that left the buyer's wallet — the charged figure, not the resource cost. */
  totalCostMicroUsdc: number;
  /** Resource cost alone, for the breakdown. `null` on an older server. */
  resourceCostMicroUsdc: number | null;
  runId: string | null;
  pipeline: string;
  version: string;
}

interface ServerResponse {
  ok?: boolean;
  error?: string;
  code?: string;
  pipeline?: string;
  version?: string;
  outputs?: Record<string, unknown>;
  run_id?: string;
  cost_actual_usdc?: number;
  total_charged_usdc?: number;
  provenance?: {
    stages?: Array<{ id?: string; ms?: number; cost_usdc?: number; model?: string }>;
  };
}

/**
 * Run `agentsmarket pipeline call <slug> --inputs … --json` and read the answer.
 *
 * `--json` matters: without it the CLI writes a human report and the only way to
 * get the stage outputs would be to scrape `── stage ──` headings.
 */
export async function runOnMarketplace(opts: ServerRunOptions): Promise<ServerRunResult> {
  const exec = opts.exec ?? execFileAsync;
  const notice = opts.notice ?? (() => undefined);

  const { command, prefix } = resolveCliInvocation(
    opts.cliCommand ?? process.env[CLI_OVERRIDE_ENV],
  );

  const args = [
    ...prefix,
    'pipeline',
    'call',
    opts.slug,
    '--inputs',
    JSON.stringify(opts.inputs ?? {}),
    '--json',
  ];

  // inputs_json carries consumer values and lands verbatim in argv; log only
  // the shape, not the values. The payload is always the second-to-last arg,
  // so a `--inputs` token in the override or slug cannot shift the redaction (#752, #757).
  const loggedArgs = [...args];
  loggedArgs[args.length - 2] = `<${Object.keys(opts.inputs ?? {}).length} keys>`;
  notice(`→ ${command} ${loggedArgs.join(' ')}`);

  let stdout = '';
  let stderr = '';
  let code = 0;
  let launchError = '';
  try {
    const res = await exec(command, args, {
      env: {
        ...process.env,
        AGENTSMARKET_PRIVATE_KEY: opts.privateKey,
        ...(opts.baseUrl ? { AGENTSMARKET_URL: opts.baseUrl } : {}),
      },
      maxBuffer: 64 * 1024 * 1024,
      timeout: opts.timeoutMs ?? DEFAULT_SERVER_TIMEOUT_MS,
    });
    stdout = res.stdout;
    stderr = res.stderr;
  } catch (e) {
    const err = e as {
      code?: number | string | null;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    const rawCode = err.code;
    // execFile sets a string code (ENOENT, EACCES, …) when the process never
    // started; that is not an exit code and not a `--json` version gap (#746).
    if (typeof rawCode === 'string' && !/^\d+$/.test(rawCode)) {
      throw new Error(
        `Could not start the CLI '${command}': ${err.message ?? rawCode}`,
      );
    }
    const numeric = typeof rawCode === 'number' ? rawCode : Number(rawCode ?? 1);
    code = Number.isFinite(numeric) ? numeric : 1;
    stdout = err.stdout ?? '';
    stderr = err.stderr ?? '';
    launchError = err.message ?? '';
  }

  const parsed = parseServerResponse(stdout);
  if (!parsed) {
    throw new Error(
      `The CLI did not return JSON (exit ${code}). ` +
      'If it printed a human report, the published CLI is older than `--json` ' +
      `(set ${CLI_OVERRIDE_ENV} to a build that has it). ` +
      (stderr.trim().slice(0, 400) || stdout.trim().slice(0, 400) || launchError),
    );
  }

  if (code !== 0 || parsed.ok !== true) {
    throw new Error(
      `Marketplace run failed${parsed.code ? ` [${parsed.code}]` : ''}: ` +
      // `??` on the slice was dead: a string is never null, so an empty
      // stderr left the paid-run failure message blank (#699).
      (parsed.error ?? (stderr.trim().slice(0, 400) || 'unknown error')),
    );
  }

  const resourceCost = typeof parsed.cost_actual_usdc === 'number' ? parsed.cost_actual_usdc : null;
  const charged = typeof parsed.total_charged_usdc === 'number' ? parsed.total_charged_usdc : resourceCost;

  return {
    outputs: parsed.outputs ?? {},
    stageTimings: (parsed.provenance?.stages ?? []).map(s => ({
      id: s.id ?? '?',
      ms: s.ms ?? 0,
      // Provenance reports DOLLARS under a `_usdc` name — the server writes
      // `cost_usdc: costMicroUsdc / 1_000_000`. Verified by running this against
      // production: a stage came back as 0.001244, and the run's own
      // `cost_actual_usdc` was 5092 for three such stages. Reading it as
      // micro-USDC understated each stage by a factor of a million.
      costMicroUsdc: Math.round((s.cost_usdc ?? 0) * 1_000_000),
      model: s.model ?? '',
    })),
    totalCostMicroUsdc: charged ?? 0,
    resourceCostMicroUsdc: resourceCost,
    runId: parsed.run_id ?? null,
    pipeline: parsed.pipeline ?? opts.slug,
    version: parsed.version ?? '',
  };
}

/**
 * The CLI prints the server response on stdout in `--json` mode, including on
 * failure. Anything the runtime logs goes to stderr, so stdout alone is the
 * document. A run that printed progress before the JSON is still recoverable:
 * the last `{` that starts a complete object wins.
 */
export function parseServerResponse(stdout: string): ServerResponse | null {
  const trimmed = stdout.trim();
  if (trimmed.length === 0) return null;
  try {
    return JSON.parse(trimmed) as ServerResponse;
  } catch { /* fall through to the salvage below */ }

  const first = trimmed.indexOf('{');
  if (first === -1) return null;
  // The scan is bounded on purpose: every candidate slice used to be re-parsed,
  // so a 1.2 MB stdout full of `}` took minutes and the step hit the server
  // timeout with no log line (audit #422). An attempt is now a real top-level
  // document end, not every `}` in the tail (#635): a trailing run of closing
  // braces must not spend the budget before the scan reaches the document.
  const ends = topLevelEnds(trimmed, first);
  let attempts = 0;
  let parsedBytes = 0;
  for (let i = ends.length - 1; i >= 0 && attempts < MAX_SALVAGE_ATTEMPTS; i--) {
    const end = ends[i];
    const length = end - first;
    // Candidates shrink as the loop advances; an oversized largest slice must
    // not abort before a smaller earlier document is tried (#740).
    if (parsedBytes + length > MAX_SALVAGE_BYTES) continue;
    parsedBytes += length;
    attempts++;
    try {
      return JSON.parse(trimmed.slice(first, end)) as ServerResponse;
    } catch { /* keep shrinking */ }
  }
  return null;
}

/**
 * The ends of every complete top-level value that starts at `first`.
 *
 * A forward scan tracks strings and nesting in O(n), so the salvage tries
 * only real depth-0 ends. Without it, a stdout carrying a valid document and
 * then 10,000 closing braces charged one attempt per brace and gave up before
 * the document (#635).
 */
function topLevelEnds(source: string, first: number): number[] {
  const ends: number[] = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = first; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) ends.push(i + 1);
      else if (depth < 0) break;
    }
  }
  return ends;
}

/** How many candidate slices the salvage may parse before giving up. */
const MAX_SALVAGE_ATTEMPTS = 64;

/** How many bytes the salvage may hand to `JSON.parse` in total. */
const MAX_SALVAGE_BYTES = 16_000_000;