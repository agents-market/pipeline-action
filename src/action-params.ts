import type { ActionInputs } from './inputs.js';

export interface ActionParams {
  inputs: ActionInputs;
  pipeline_spec: string;
  pipeline_inputs: Record<string, unknown>;
  resolved_from: 'file' | 'inline';
  /**
   * Environment the inputs were read from, reused for `${VAR}` expansion
   * (#884). Absent on legacy hand-built params; expansion then falls back to
   * process.env.
   */
  env?: NodeJS.ProcessEnv;
}
