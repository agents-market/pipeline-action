/**
 * v0.3.0 — Per-job pipeline source cache.
 *
 * GitHub Actions wipes `$RUNNER_TEMP` between jobs, so we use it as a
 * free per-job cache directory. A consumer workflow that runs the action
 * multiple times in the same job (matrix builds, multiple steps in a
 * single job) reuses the cached pipeline.yaml content + the mtime hash
 * we record at fetch time.
 *
 * Cache key: SHA-256 of the absolute file path (deterministic, opaque).
 * Cache value: JSON `{ content, mtimeMs, size }` written atomically via
 * `{file}.{pid}.{ts}.tmp` rename so concurrent readers never see a
 * partial file.
 *
 * Invalidation: on every read we re-stat the source file. If the mtime
 * has changed since the cache was written, we treat it as a miss and
 * re-fetch. Size mismatches are treated the same way (defense in depth
 * against clock skew on some filesystems).
 *
 * Cache location: `$RUNNER_TEMP/pipeline-action-cache/` (per-job temp
 * directory). Cleared between jobs automatically by GH Actions — no
 * manual cleanup needed.
 */

import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

export interface CachedPipelineSource {
  content: string;
  mtimeMs: number;
  size: number;
  cacheHit: boolean;
}

export interface SourceCacheOpts {
  /** Override the cache root (defaults to `$RUNNER_TEMP/pipeline-action-cache`). */
  cacheDir?: string;
  /** Override the system stat() for tests. */
  stat?: (file: string) => Promise<{ mtimeMs: number; size: number }>;
  /** Override the readFile() for tests. */
  readFile?: (file: string) => Promise<string>;
}

interface CacheRecord {
  content: string;
  mtimeMs: number;
  size: number;
}

function hashKey(file: string): string {
  return crypto.createHash('sha256').update(path.resolve(file)).digest('hex').slice(0, 32);
}

function defaultCacheDir(): string {
  const runnerTemp = process.env.RUNNER_TEMP;
  if (runnerTemp && runnerTemp.length > 0) return path.join(runnerTemp, 'pipeline-action-cache');
  return path.join(os.tmpdir(), 'pipeline-action-cache');
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

async function readJsonFile<T>(file: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(file, 'utf8');
    return JSON.parse(raw) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

async function atomicWriteFile(file: string, contents: string): Promise<void> {
  const unique = crypto.randomBytes(8).toString('hex');
  const tmp = `${file}.${process.pid}.${Date.now()}.${unique}.tmp`;
  await fs.writeFile(tmp, contents, 'utf8');
  await fs.rename(tmp, file);
}

/**
 * Fetch the pipeline source for `file`, caching the result on disk for
 * subsequent calls in the same GH Actions job.
 *
 * Behavior:
 *  - On first call (cache miss): runs `fetchFn()`, stores the result, returns.
 *  - On subsequent calls (cache hit): returns the cached content without
 *    invoking `fetchFn`, unless the source file's mtime/size has changed
 *    since the cache was populated (in which case it's a miss and we re-fetch).
 */
export async function getCachedPipelineSource(
  file: string,
  fetchFn: () => Promise<string>,
  opts: SourceCacheOpts = {},
): Promise<CachedPipelineSource> {
  const cacheDir = opts.cacheDir ?? defaultCacheDir();
  const statFn =
    opts.stat ??
    (async (f: string): Promise<{ mtimeMs: number; size: number }> => {
      const s = await fs.stat(f);
      return { mtimeMs: s.mtimeMs, size: s.size };
    });

  await ensureDir(cacheDir);
  const cacheFile = path.join(cacheDir, `${hashKey(file)}.json`);

  let currentStat: { mtimeMs: number; size: number } | null = null;
  try {
    currentStat = await statFn(file);
  } catch {
    currentStat = null;
  }

  const cached = await readJsonFile<CacheRecord>(cacheFile);
  if (cached !== null && currentStat !== null) {
    if (cached.mtimeMs === currentStat.mtimeMs && cached.size === currentStat.size) {
      return { content: cached.content, mtimeMs: cached.mtimeMs, size: cached.size, cacheHit: true };
    }
  }

  const content = await fetchFn();
  let mtimeMs = currentStat?.mtimeMs ?? 0;
  let size = currentStat?.size ?? Buffer.byteLength(content, 'utf8');
  if (currentStat === null) {
    try {
      const freshStat = await statFn(file);
      mtimeMs = freshStat.mtimeMs;
      size = freshStat.size;
    } catch {
      mtimeMs = 0;
      size = Buffer.byteLength(content, 'utf8');
    }
  }
  const record: CacheRecord = { content, mtimeMs, size };
  await atomicWriteFile(cacheFile, JSON.stringify(record));
  return { content, mtimeMs, size, cacheHit: false };
}

/** Test helper: read a cache file directly (returns null if absent). */
export async function readCacheFile(
  file: string,
  opts: SourceCacheOpts = {},
): Promise<CachedPipelineSource | null> {
  const cacheDir = opts.cacheDir ?? defaultCacheDir();
  const cacheFile = path.join(cacheDir, `${hashKey(file)}.json`);
  const cached = await readJsonFile<CacheRecord>(cacheFile);
  if (cached === null) return null;
  return { ...cached, cacheHit: true };
}

/** Test helper: wipe the cache root. Not used in production. */
export async function clearCache(opts: SourceCacheOpts = {}): Promise<void> {
  const cacheDir = opts.cacheDir ?? defaultCacheDir();
  await fs.rm(cacheDir, { recursive: true, force: true });
}
