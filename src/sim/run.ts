/**
 * Balance simulator, command line (docs/milestones/M3.md §3.7): `npm run sim -- --help`.
 * Standard output is the same for the same arguments; how long it took goes to standard error.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { CONTENT, type Content } from "../content";
import { serializeSave } from "../core/save";
import { compareLaterEra, compareRuns } from "./compare";
import { defaultWorkers, mixJobs, presetJobs, runCrowd, runJob, type Job } from "./crowd";
import { eraRows, findProblems, repeatRows, runRows, type Crowd } from "./eras";
import { eraPurchases, playedEras, summarize, type CrowdRun } from "./metrics";
import { parseAssignment, patchContent } from "./patch";
import { EXTRA_PRESETS, MIXES, PRESETS, PRESET_NAMES, findPreset, mixCounts } from "./players";
import {
  agreementTable,
  crowdTable,
  dailyTable,
  detailsText,
  eraTables,
  playerText,
  problemTable,
  repeatTable,
  runTable,
  targetTable,
  toJson,
} from "./report";
import type { SimOptions } from "./simulate";
import { eraIndexOf, startState, typicalStart } from "../core/eraStart";
import { bandOf, judge } from "./targets";
import { m6Study } from "./m6study";
import { missionShares, summarizeDaily } from "./daily";

const HELP = `Usage: npm run sim -- [options]

  (no options)             the Garage in fast mode, 1,000 players per preset and the standard mixed crowd, seed 1
  --preset <id>            only this preset (repeatable): ${PRESETS.map((p) => p.id).join(", ")};
                           only when named: ${EXTRA_PRESETS.map((p) => p.id).join(", ")}
  --mix <name>             only this mixed crowd: ${Object.keys(MIXES).join(", ")}
  --runs <n>               players per crowd (default 1000)
  --seed <n>               base seed (default 1)
  --exact                  simulate every tap
  --until <era>            play until the goal of this era: ${CONTENT.eras.map((e) => e.id).join(", ")}
  --days <n>               play on for this many days, also through repeated runs of the last era
  --era <era>              start at the beginning of this era and play it (with --until or --days: from there on)
  --blueprints <n>         Blueprints at that start (default: 5 per era before it, plus 5)
  --compare                exact against fast, per preset, in the Garage or in --era; a failed limit gives exit code 1
                           (default 1,000 players per preset, in later eras 200)
  --player <preset>:<n>    one player of a crowd, with the timeline
  --set <path>=<value>     change a content number (repeatable), e.g. eras.garage.goal.cost=400000
  --sweep <path>=<a,b,c>   one result per value
  --workers <n>            worker threads (default: half the processor threads, at most 8)
  --save-eras <dir>        only write one save file per era, at its beginning (see README.md)
  --json <file>            also write the results as JSON, e.g. sim-reports/x.json
  --all-perks              every player owns every streak perk from the start (M7: information for M9)
  --no-perks               streak milestones give no perks (M7 §11: compare with the perks earned at the players' own pace)
  --m6-study <part>        the M6 study (docs/milestones/M6-sim.md): all or incoming (the same since M6a); with --runs, --seed and --set only
`;

const DEFAULT_RUNS = 1000;
/** For --compare in a later era: exact mode is slow there. */
const LATER_ERA_COMPARE_RUNS = 200;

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
        until: { type: "string" },
        era: { type: "string" },
        blueprints: { type: "string" },
        "save-eras": { type: "string" },
        player: { type: "string" },
        set: { type: "string", multiple: true },
        sweep: { type: "string" },
        workers: { type: "string" },
        json: { type: "string" },
        "m6-study": { type: "string" },
        "all-perks": { type: "boolean" },
        "no-perks": { type: "boolean" },
      },
    }),
  );
  if (values.compare && (values.exact || values.mix !== undefined || values.days !== undefined || values.until !== undefined || values.sweep !== undefined)) {
    throw new UsageError("--compare can't be combined with --exact, --mix, --days, --until or --sweep");
  }
  if (values.days !== undefined && values.until !== undefined) throw new UsageError("--days can't be combined with --until");
  if (values["all-perks"] && values["no-perks"]) throw new UsageError("--all-perks can't be combined with --no-perks");
  if (values.blueprints !== undefined && values.era === undefined) throw new UsageError("--blueprints needs --era");
  const { "save-eras": saveDir, set: _set, seed: _seed, ...others } = values;
  if (saveDir !== undefined && Object.keys(others).length > 0) throw new UsageError("--save-eras can only be combined with --seed and --set");
  const { "m6-study": study, runs: _runs, ...notForStudy } = others;
  if (study !== undefined && Object.keys(notForStudy).length > 0) throw new UsageError("--m6-study can only be combined with --runs, --seed and --set");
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
  workers: number,
): Promise<{ crowds: Crowd[]; results: CrowdRun[] }> {
  const key = (j: { traits: { id: string }; player: number }) => `${j.traits.id}:${j.player}`;
  const crowds = [
    ...chosen.presets.map((id) => ({ id, name: PRESET_NAMES[id] ?? id, jobs: presetJobs(id, runs, options) })),
    ...chosen.mixes.map((id) => ({ id: `mix ${id}`, name: `Mix: ${id}`, jobs: mixJobs(MIXES[id]!, runs, options) })),
  ];
  const unique = new Map<string, Job>(crowds.flatMap((c) => c.jobs).map((j) => [key(j), j]));
  const results = await runCrowd([...unique.values()], workers);
  const byPlayer = new Map([...unique.keys()].map((k, i) => [k, results[i]!]));
  return { crowds: crowds.map(({ id, name, jobs }) => ({ id, name, runs: jobs.map((j) => byPlayer.get(key(j))!) })), results };
}

/** The players of a run by type, also when only a mix was chosen. */
function byType(results: CrowdRun[]): Crowd[] {
  return [...new Set(results.map((r) => r.preset))].map((id) => ({ id, name: PRESET_NAMES[id] ?? id, runs: results.filter((r) => r.preset === id) }));
}

/** The report of one set of crowds. `details`: with everything known about the only era played. */
function report({ crowds, results }: { crowds: Crowd[]; results: CrowdRun[] }, options: SimOptions, details: boolean): { text: string; json: object } {
  const { content, start, until } = options;
  const first = start ? content.eras[eraIndexOf(start.era, content)]! : content.eras[0]!;
  const oneEra = until.kind === "era" && until.era === first.id;
  const summaries = crowds.map((c) => summarize(c.id, c.name, playedEras(c.runs, first.id), bandOf, eraPurchases(first)));
  const detailTexts = details ? summaries.map((s) => `${detailsText(s)}\n`) : [];

  // The M3 targets are made for a Garage played from the beginning.
  const targets = start ? [] : judge(summaries, content, first);
  if (oneEra && !start) return { text: [`${crowdTable(summaries)}\n`, ...detailTexts, targetTable(targets)].join("\n"), json: { summaries, targets } };

  const types = byType(results);
  const rows = [...types, ...crowds.filter((c) => !types.some((t) => t.id === c.id))];
  const eras = eraRows(rows, content);
  const repeats = repeatRows(rows);
  const whole = runRows(rows, content);
  const problems = findProblems(types, content);
  const daily = rows.map((c) => summarizeDaily(c.id, c.name, c.runs));
  const missions = missionShares(types.flatMap((t) => t.runs));
  const nameOf = eraNames(content);
  const lastEra = content.eras[content.eras.length - 1]!.name;
  const parts = [
    eraTables(eras, nameOf),
    ...(repeats.length > 0 ? [repeatTable(repeats, lastEra)] : []),
    ...(oneEra ? detailTexts : []),
    ...(oneEra ? [] : [runTable(whole, lastEra)]),
    ...(start ? [] : [`THE GARAGE\n${targetTable(targets)}`]),
    dailyTable(daily, missions),
    problemTable(problems),
  ];
  return { text: parts.join("\n\n"), json: { eras, repeats, whole, daily, missions, problems, ...(start ? {} : { targets }), ...(oneEra ? { summaries } : {}) } };
}

/** The content with streak milestones that give their gifts but no perks (--no-perks). */
function withoutPerks(content: Content): Content {
  const { streak } = content.daily;
  return { ...content, daily: { ...content.daily, streak: { ...streak, milestones: streak.milestones.map((m) => ({ ...m, perk: null })) } } };
}

const eraNames = (content: Content) => (id: string): string => content.eras[eraIndexOf(id, content)]!.name;

/** Writes one save file per era, as a typical player begins it. Loading one pays no absence: it has no wall-clock stamp. */
function writeEraSaves(dir: string, seed: number, content: Content): void {
  mkdirSync(dir, { recursive: true });
  content.eras.forEach(({ id }, i) => {
    const file = join(dir, `${i + 1}-${id}.json`);
    writeFileSync(file, serializeSave(startState(seed, typicalStart(id, content), content)));
    console.log(`wrote ${file}`);
  });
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
  const seed = args.seed === undefined ? 1 : integer("seed", args.seed, 0);
  const workers = args.workers === undefined ? defaultWorkers() : integer("workers", args.workers, 1);
  const patch = (content: Content, path: string, value: string): Content => fromArguments(() => patchContent(content, path, number(value)));
  const content = (args.set ?? []).reduce((c, text) => {
    const { path, value } = fromArguments(() => parseAssignment(text));
    return patch(c, path, value);
  }, args["no-perks"] ? withoutPerks(CONTENT) : CONTENT);
  if (args["save-eras"] !== undefined) return writeEraSaves(args["save-eras"], seed, content);
  const study = args["m6-study"];
  if (study !== undefined) {
    if (study !== "all" && study !== "incoming") throw new UsageError(`--m6-study must be all or incoming, got "${study}"`);
    if (args.set) console.log(`content changed: ${args.set.join(", ")}`);
    return m6Study(content, { runs: args.runs === undefined ? DEFAULT_RUNS : integer("runs", args.runs, 1), seed });
  }

  const firstEra = content.eras[0]!.id;
  const playedEra = args.era ?? firstEra;
  const blueprints = args.blueprints === undefined ? undefined : integer("blueprints", args.blueprints, 0);
  const fromStart = playedEra === firstEra && blueprints === undefined;
  const start = fromStart ? undefined : fromArguments(() => typicalStart(playedEra, content, blueprints));
  const untilEra = args.until ?? playedEra;
  if (fromArguments(() => eraIndexOf(untilEra, content)) < eraIndexOf(playedEra, content)) throw new UsageError(`--until ${untilEra} comes before --era ${playedEra}`);
  const until: SimOptions["until"] = args.days === undefined ? { kind: "era", era: untilEra } : { kind: "days", days: integer("days", args.days, 1) };
  const options: SimOptions = { content, seed, mode: args.exact ? "exact" : "fast", until, ...(start ? { start } : {}), ...(args["all-perks"] ? { allPerks: true } : {}) };
  const later = playedEra !== firstEra;
  const runs = args.runs === undefined ? (args.compare && later ? LATER_ERA_COMPARE_RUNS : DEFAULT_RUNS) : integer("runs", args.runs, 1);
  const chosen = chosenCrowds(args, runs);

  const nameOf = eraNames(content);
  const settings = [
    `${args.compare ? "fast against exact" : `${options.mode} mode`}, seed ${seed}`,
    ...(start ? [`from the beginning of ${nameOf(playedEra)} with ${start.blueprints} Blueprints`] : []),
    until.kind === "days" ? `${until.days} days` : start || untilEra !== firstEra ? `until the goal of ${nameOf(untilEra)}` : "until the goal",
    ...(args["all-perks"] ? ["all streak perks"] : []),
    ...(args["no-perks"] ? ["no streak perks"] : []),
    ...(args.set ?? []),
  ].join(", ");
  const json: Record<string, unknown> = { settings };
  console.log(`Garage to Galaxy simulator: ${settings}\n`);
  const started = performance.now();

  if (args.player !== undefined) {
    const at = args.player.lastIndexOf(":");
    const traits = fromArguments(() => findPreset(args.player!.slice(0, Math.max(0, at))));
    const player = integer("player", args.player.slice(at + 1), 0);
    const run = runJob({ traits, player, options });
    console.log(playerText(PRESET_NAMES[traits.id] ?? traits.id, player, run, nameOf));
    json.player = run;
  } else if (args.compare) {
    const era = content.eras[eraIndexOf(playedEra, content)]!;
    const jobs = (mode: SimOptions["mode"]) => chosen.presets.flatMap((id) => presetJobs(id, runs, { ...options, mode }));
    const exact = await runCrowd(jobs("exact"), workers);
    const fast = await runCrowd(jobs("fast"), workers);
    const agreement = chosen.presets.map((id) => {
      const of = (results: CrowdRun[]) => playedEras(results.filter((r) => r.preset === id), era.id);
      return { preset: id, rows: (later ? compareLaterEra : compareRuns)(of(exact), of(fast), era) };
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
      const changed = { ...options, content: variant.content };
      const run = await simulateCrowds(chosen, runs, changed, workers);
      const { text, json: values } = report(run, changed, false);
      results.push(...run.results);
      console.log(`===== ${path} = ${variant.value} =====\n\n${text}\n`);
      (json.sweep as unknown[]).push({ path, value: Number(variant.value), ...values });
    }
    sayTime(results, performance.now() - started, workers);
  } else {
    const run = await simulateCrowds(chosen, runs, options, workers);
    const { text, json: values } = report(run, options, true);
    console.log(text);
    Object.assign(json, values);
    sayTime(run.results, performance.now() - started, workers);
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
