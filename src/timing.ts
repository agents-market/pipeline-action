/**
 * v0.3.2 — per-stage wall-clock instrumentation.
 */

export type StageName = 'validate' | 'fetch_source' | 'run_pipeline' | 'format_output';

const STAGE_ORDER: readonly StageName[] = [
  'validate',
  'fetch_source',
  'run_pipeline',
  'format_output',
] as const;

export class Timings {
  private readonly starts: Map<StageName, number> = new Map();
  private readonly durations: Map<StageName, number> = new Map();

  start(name: StageName): void {
    if (this.starts.has(name)) return;
    this.starts.set(name, performance.now());
  }

  end(name: StageName): void {
    const startedAt = this.starts.get(name);
    if (startedAt === undefined) return;
    const elapsedMs = performance.now() - startedAt;
    this.durations.set(name, Math.round(elapsedMs));
    this.starts.delete(name);
  }

  toJSON(): Record<`${StageName}_ms`, number> {
    const out = {} as Record<`${StageName}_ms`, number>;
    for (const stage of STAGE_ORDER) {
      out[`${stage}_ms`] = this.durations.get(stage) ?? 0;
    }
    return out;
  }

  toJSONString(): string {
    return JSON.stringify(this.toJSON());
  }
}
