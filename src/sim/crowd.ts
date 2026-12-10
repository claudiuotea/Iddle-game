/**
 * Crowds of simulated players, spread over worker threads. Every player is independent (own seed) and results are
 * stored by player order, so the output is identical for any number of workers.
 */
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import type { CrowdRun } from "./metrics";
import { findPreset, mixCounts, playerSeed, type PlayerTraits } from "./players";
import { simulatePlayer, type SimOptions } from "./simulate";

/** One player to simulate. `options.seed` is the base seed of the run. */
export interface Job {
  traits: PlayerTraits;
  /** Number within the preset's crowd, from 0. */
  player: number;
  options: SimOptions;
}

/** Most worker threads used by default (more was slower in the prototype). */
const MAX_DEFAULT_WORKERS = 8;
/** Players per message: small enough to share the work evenly, big enough to keep messages rare. */
const BATCH = 10;

export function defaultWorkers(): number {
  return Math.max(1, Math.min(MAX_DEFAULT_WORKERS, Math.floor(availableParallelism() / 2)));
}

/** The first `count` players of a preset's crowd. */
export function presetJobs(presetId: string, count: number, options: SimOptions): Job[] {
  const traits = findPreset(presetId);
  return Array.from({ length: count }, (_, player) => ({ traits, player, options }));
}

/** A mixed crowd: exact numbers per preset, the first players of each preset's crowd. */
export function mixJobs(mix: Record<string, number>, total: number, options: SimOptions): Job[] {
  return mixCounts(mix, total).flatMap(({ preset, count }) => presetJobs(preset, count, options));
}

export function runJob({ traits, player, options }: Job): CrowdRun {
  return { ...simulatePlayer(traits, { ...options, seed: playerSeed(options.seed, traits.id, player) }), player };
}

/** Runs all jobs and returns their results in the same order. With 1 worker everything runs in this thread. */
export async function runCrowd(jobs: Job[], workers: number = defaultWorkers()): Promise<CrowdRun[]> {
  if (!Number.isInteger(workers) || workers < 1) throw new RangeError(`workers must be an integer >= 1, got ${workers}`);
  const threads = Math.min(workers, Math.ceil(jobs.length / BATCH));
  if (threads <= 1) return jobs.map(runJob);

  const results = new Array<CrowdRun>(jobs.length);
  let nextJob = 0;
  const started: Worker[] = [];
  const runWorker = () =>
    new Promise<void>((resolve, reject) => {
      // The worker file is TypeScript, so tsx must load it (also when a test starts it).
      const worker = new Worker(new URL("./worker.ts", import.meta.url), { execArgv: ["--import", "tsx"] });
      started.push(worker);
      const sendNext = () => {
        if (nextJob >= jobs.length) return resolve();
        const from = nextJob;
        nextJob = Math.min(jobs.length, from + BATCH);
        worker.postMessage({ from, jobs: jobs.slice(from, nextJob) } satisfies WorkerRequest);
      };
      worker.on("message", ({ from, runs }: WorkerResponse) => {
        runs.forEach((run, i) => (results[from + i] = run));
        sendNext();
      });
      worker.on("error", reject);
      worker.on("exit", (code) => reject(new Error(`simulator worker stopped with code ${code}`)));
      sendNext();
    });
  try {
    await Promise.all(Array.from({ length: threads }, runWorker));
  } finally {
    await Promise.all(started.map((w) => w.terminate()));
  }
  return results;
}

export interface WorkerRequest {
  from: number;
  jobs: Job[];
}

export interface WorkerResponse {
  from: number;
  runs: CrowdRun[];
}
