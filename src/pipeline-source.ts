/**
 * Pipeline source resolution: either from file (pipeline_file) or inline
 * string (pipeline_yaml). Mutual exclusion: exactly one source must be provided.
 */

import * as fs from 'node:fs/promises';
import { resolve } from 'node:path';

import type { ActionInputs } from './inputs.js';
import type { ActionParams } from './action-params.js';

export class PipelineSourceError extends Error {}

const SOURCE_ERROR =
  'Exactly one of `pipeline_file` or `pipeline_yaml` must be provided (got both or neither).';

export async function resolvePipelineSource(
  inputs: ActionInputs,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ActionParams> {
  const hasFile = !!inputs.pipeline_file;
  const hasInline = !!inputs.pipeline_yaml;
  if (hasFile && hasInline) {
    throw new PipelineSourceError(SOURCE_ERROR);
  }
  if (!hasFile && !hasInline) {
    // Server mode still needs the local YAML for the stage count, name and
    // shell-consent check; the standalone message read as if the spec were
    // malformed and never named the marketplace path (#733).
    if (inputs.agent_key || inputs.pipeline) {
      throw new PipelineSourceError(
        'Server mode (marketplace run) still needs the pipeline YAML locally: ' +
          'provide `pipeline_file` (e.g. the installed pipeline.yaml) or `pipeline_yaml`. ' +
          'The marketplace key and `pipeline` slug alone do not carry the spec the action needs.',
      );
    }
    throw new PipelineSourceError(SOURCE_ERROR);
  }

  let pipeline_spec: string;
  let resolved_from: 'file' | 'inline';
  if (hasFile) {
    const rawPath = inputs.pipeline_file!;
    // action.yml promises relative paths resolve against $GITHUB_WORKSPACE,
    // not whatever cwd a step's working-directory set (#903).
    const filePath = resolve(env.GITHUB_WORKSPACE ?? process.cwd(), rawPath);
    try {
      pipeline_spec = await fs.readFile(filePath, 'utf8');
    } catch (e) {
      throw new PipelineSourceError(`Cannot read pipeline_file=${filePath}: ${(e as Error).message}`);
    }
    resolved_from = 'file';
  } else {
    pipeline_spec = inputs.pipeline_yaml!;
    resolved_from = 'inline';
  }

  const pipeline_inputs = parseInlineInputs(inputs.inputs_json);
  return {
    inputs,
    pipeline_spec,
    pipeline_inputs,
    resolved_from,
    env,
  };
}

function parseInlineInputs(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new PipelineSourceError(`Invalid inputs_json: ${(e as Error).message}`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new PipelineSourceError('inputs_json must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}
