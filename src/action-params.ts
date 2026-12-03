import type { ActionInputs } from './inputs.js';

export interface ActionParams {
  inputs: ActionInputs;
  pipeline_spec: string;
  pipeline_inputs: Record<string, unknown>;
  resolved_from: 'file' | 'inline';
}
