/**
 * Balance simulator, command line (docs/milestones/M3.md §3.7): `npm run sim -- --help`.
 * Standard output is the same for the same arguments; how long it took goes to standard error.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { CONTENT, type Content, type EraDef } from "../content";
import { compareRuns } from "./compare";
import { defaultWorkers, mixJobs, presetJobs, runCrowd, runJob, type Job } from "./crowd";
import { eraPurchases, playedEras, summarize, type CrowdRun, type Summary } from "./metrics";
import { parseAssignment, patchContent } from "./patch";
import { MIXES, PRESETS, PRESET_NAMES, findPreset, mixCounts } from "./players";
import { agreementTable, crowdTable, detailsText, playerText, targetTable, toJson } from "./report";
import type { SimOptions } from "./simulate";
import { bandOf, judge } from "./targets";

const HELP = `Usage: npm run sim -- [options]

  (no options)             fast mode, 1,000 players per preset and the standard mixed crowd, seed 1
  --preset <id>            only this preset (repeatable): ${PRESETS.map((p) => p.id).join(", ")}
  --mix <name>             only this mixed crowd: ${Object.keys(MIXES).join(", ")}
  --runs <n>               players per crowd (default 1000)
  --seed <n>               base seed (default 1)
  --exact                  simulate every tap
  --compare                exact against fast, per preset; a failed limit gives exit code 1
  --days <n>               play on after the goal for this many days
  --player <preset>:<n>    one player of a crowd, with the timeline
  --set <path>=<value>     change a content number (repeatable), e.g. eras.garage.goal.cost=400000
  --sweep <path>=<a,b,c>   one result per value
  --workers <n>            worker threads (default: half the processor threads, at most 8)
  --json <file>            also write the results as JSON, e.g. sim-reports/x.json
`;

const DEFAULT_RUNS = 1000;

/** A mistake in the arguments: the message is enough, without a stack trace. */
class UsageError extends Error {}

function integer(name: string, text: string, min: number): number {
  const n = Number(text);
  if (text.trim() === "" || !Number.isSafeInteger(n) || n < min) throw new UsageError(`--${name} must be a whole number of at least ${min}, got "${text}"`);
  return n;
}

function number(text: string): number {
  if (text.trim() === "" || !Number.isFinite(Number(text))) throw new UsageError(`not a number: "${text}"`);
  return Number(text);
}

/** Turns errors about names and paths from the arguments into usage errors. */
function fromArguments<T>(f: () => T): T {
  try {
    return f();
  } catch (error) {
    throw new UsageError((error as Error).message);
  }
}

function readArguments() {
  const { values } = fromArguments(() =>
    parseArgs({
      options: {
        help: { type: "boolean" },
        preset: { type: "string", multiple: true },
        mix: { type: "string" },
        runs: { type: "string" },
        seed: { type: "string" },
        exact: { type: "boolean" },
        compare: { type: "boolean" },
        days: { type: "string" },
        player: { type: "string" },
        set: { type: "string", multiple: true },
        sweep: { type: "string" },
        workers: { type: "string" },
        json: { type: "string" },
      },
    }),
  );
  if (values.compare && (values.exact || values.mix !== undefined || values.days !== undefined || values.sweep !== undefined)) {
    throw new UsageError("--compare can't be combined with --exact, --mix, --days or --sweep");
  }
  if (values.player !== undefined && (values.compare || values.mix !== undefined || values.preset || values.sweep !== undefined || values.runs !== undefined)) {
    throw new UsageError("--player can't be combined with --compare, --mix, --preset, --sweep or --runs");
  }
  if (values.preset && new Set(values.preset).size !== values.preset.length) throw new UsageError("the same --preset was given twice");
  return values;
}

type Arguments = ReturnType<typeof readArguments>;

/** Which crowds to report: by default every preset and the standard mix. */
function chosenCrowds(args: Arguments, runs: number): { presets: string[]; mixes: string[] } {
  const presets = args.preset ?? (args.mix === undefined ? PRESETS.map((p) => p.id) : []);
  const mixes = args.mix !== undefined ? [args.mix] : args.preset ? [] : ["standard"];
  for (const id of presets) fromArguments(() => findPreset(id));
  for (const name of mixes) {
    const mix = Object.hasOwn(MIXES, name) ? MIXES[name] : undefined;
    if (!mix) throw new UsageError(`unknown mix "${name}" (known: ${Object.keys(MIXES).join(", ")})`);
    fromArguments(() => mixCounts(mix, runs));
  }
  return { presets, mixes };
}

/** Simulates the chosen crowds. A player who is in a preset's crowd and in a mix is simulated once. */
async function simulateCrowds(
  chosen: { presets: string[]; mixes: string[] },
  runs: number,
  options: SimOptions,
  era: EraDef,
  workers: number,
): Promise<{ summaries: Summary[]; results: CrowdRun[] }> {
  const key = (j: { traits: { id: string }; player: number }) => `${j.traits.id}:${j.player}`;
  const crowds = [
    ...chosen.presets.map((id) => ({ id, name: PRESET_NAMES[id] ?? id, jobs: presetJobs(id, runs, options) })),
    ...chosen.mixes.map((id) => ({ id: `mix ${id}`, name: `Mix: ${id}`, jobs: mixJobs(MIXES[id]!, runs, options) })),
  ];
  const unique = new Map<string, Job>(crowds.flatMap((c) => c.jobs).map((j) => [key(j), j]));
  const results = await runCrowd([...unique.values()], workers);
  const byPlayer = new Map([...unique.keys()].map((k, i) => [k, results[i]!]));
  const summaries = crowds.map((c) => summarize(c.id, c.name, playedEras(c.jobs.map((j) => byPlayer.get(key(j))!), era.id), bandOf, eraPurchases(era)));
  return { summaries, results };
}

function sayTime(results: CrowdRun[], milliseconds: number, workers: number): void {
  const decisions = results.reduce((n, r) => n + r.total.decisions, 0);
  const purchases = results.reduce((n, r) => n + r.total.purchases, 0);
  const each = (n: number) => ((milliseconds * 1000) / n).toFixed(1);
  console.error(
    `(${results.length} players, ${purchases} purchases and ${decisions} decisions in ${(milliseconds / 1000).toFixed(2)} s on ${workers} worker(s): ` +
      `${(milliseconds / results.length).toFixed(2)} ms per player, ${each(decisions)} µs per decision)`,
  );
}

async function main(): Promise<void> {
  const args = readArguments();
  if (args.help) return console.log(HELP);
  const runs = args.runs === undefined ? DEFAULT_RUNS : integer("runs", args.runs, 1);
  const seed = args.seed === undefined ? 1 : integer("seed", args.seed, 0);
  const workers = args.workers === undefined ? defaultWorkers() : integer("workers", args.workers, 1);
  const until: SimOptions["until"] = args.days === undefined ? { kind: "goal" } : { kind: "days", days: integer("days", args.days, 1) };
  const chosen = chosenCrowds(args, runs);

  const patch = (content: Content, path: string, value: string): Content => fromArguments(() => patchContent(content, path, number(value)));
  const content = (args.set ?? []).reduce((c, text) => {
    const { path, value } = fromArguments(() => parseAssignment(text));
    return patch(c, path, value);
  }, CONTENT);
  const options: SimOptions = { content, seed, mode: args.exact ? "exact" : "fast", until };

  const settings = [
    `${args.compare ? "fast against exact" : `${options.mode} mode`}, seed ${seed}`,
    until.kind === "days" ? `${until.days} days` : "until the goal",
    ...(args.set ?? []),
  ].join(", ");
  /** The era the report is about. */
  const era = content.eras[0]!;
  const json: Record<string, unknown> = { settings };
  console.log(`Garage to Galaxy simulator: ${settings}\n`);
  const started = performance.now();

  if (args.player !== undefined) {
    const at = args.player.lastIndexOf(":");
    const traits = fromArguments(() => findPreset(args.player!.slice(0, Math.max(0, at))));
    const player = integer("player", args.player.slice(at + 1), 0);
    const run = runJob({ traits, player, options });
    console.log(playerText(PRESET_NAMES[traits.id] ?? traits.id, player, run));
    json.player = run;
  } else if (args.compare) {
    const jobs = (mode: SimOptions["mode"]) => chosen.presets.flatMap((id) => presetJobs(id, runs, { ...options, mode }));
    const exact = await runCrowd(jobs("exact"), workers);
    const fast = await runCrowd(jobs("fast"), workers);
    const agreement = chosen.presets.map((id) => {
      const of = (results: CrowdRun[]) => playedEras(results.filter((r) => r.preset === id), era.id);
      return { preset: id, rows: compareRuns(of(exact), of(fast), era) };
    });
    for (const { preset, rows } of agreement) console.log(agreementTable(`${PRESET_NAMES[preset] ?? preset} (${runs} players)`, rows) + "\n");
    const failed = agreement.flatMap((a) => a.rows).filter((r) => !r.ok).length;
    console.log(failed === 0 ? "AGREEMENT: every limit holds" : `AGREEMENT: ${failed} limit(s) failed`);
    if (failed > 0) process.exitCode = 1;
    json.agreement = agreement;
    sayTime([...exact, ...fast], performance.now() - started, workers);
  } else if (args.sweep !== undefined) {
    const { path, value } = fromArguments(() => parseAssignment(args.sweep!));
    const variants = value.split(",").map((v) => ({ value: v, content: patch(content, path, v) }));
    const results: CrowdRun[] = [];
    json.sweep = [];
    for (const variant of variants) {
      const run = await simulateCrowds(chosen, runs, { ...options, content: variant.content }, variant.content.eras[0]!, workers);
      const targets = judge(run.summaries, variant.content, variant.content.eras[0]!);
      results.push(...run.results);
      console.log(`===== ${path} = ${variant.value} =====\n\n${crowdTable(run.summaries)}\n\n${targetTable(targets)}\n`);
      (json.sweep as unknown[]).push({ path, value: Number(variant.value), summaries: run.summaries, targets });
    }
    sayTime(results, performance.now() - started, workers);
  } else {
    const { summaries, results } = await simulateCrowds(chosen, runs, options, era, workers);
    const targets = judge(summaries, content, era);
    console.log(`${crowdTable(summaries)}\n`);
    for (const s of summaries) console.log(`${detailsText(s)}\n`);
    console.log(targetTable(targets));
    json.summaries = summaries;
    json.targets = targets;
    sayTime(results, performance.now() - started, workers);
  }

  if (args.json !== undefined) {
    mkdirSync(dirname(args.json), { recursive: true });
    writeFileSync(args.json, toJson(json));
    console.error(`(wrote ${args.json})`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof UsageError ? `${error.message}\nSee: npm run sim -- --help` : error);
  process.exitCode = 1;
});
