/**
 * The M6 study (docs/milestones/M6-sim.md), part "being raided". Since M6b the rules are the game's (src/core/defense.ts): the study compares
 * settings of the content (defense, shields) against nobody raiding. The study of the player's own raids ended with M6a; its results stay in M6-sim.md.
 * Run: `npm run sim -- --m6-study all|incoming [--runs 1000] [--seed 1] [--set path=value ...]`. Deterministic for the same arguments.
 * `--set defense.…` changes the "as built" row and the base of the others.
 */
import type { Content } from "../content";
import { typicalStart } from "../core/eraStart";
import { presetJobs, runCrowd } from "./crowd";
import { withoutIncomingRaids } from "./m6";
import type { CrowdRun, EraMetrics } from "./metrics";
import { PRESETS, PRESET_NAMES } from "./players";
import type { SimOptions } from "./simulate";

const DAY = 86400;

/** Set by m6Study for one run. */
let content: Content;
let runs = 0;
let seed = 0;

async function crowd(era: string, until: string, withContent: Content): Promise<Map<string, CrowdRun[]>> {
  const options: SimOptions = { content: withContent, seed, mode: "fast", until: { kind: "era", era: until }, start: typicalStart(era, withContent), m6: true };
  const jobs = PRESETS.flatMap((p) => presetJobs(p.id, runs, options));
  const results = await runCrowd(jobs);
  const broken = results.flatMap((r) => r.brokenRules);
  if (broken.length > 0) console.log(`BROKEN RULES: ${[...new Set(broken)].join("; ")}`);
  const stuck = results.filter((r) => r.gaveUp).length;
  if (stuck > 0) console.log(`STUCK: ${stuck} players gave up`);
  return new Map(PRESETS.map((p) => [p.id, results.filter((r) => r.preset === p.id)]));
}

const eraOf = (r: CrowdRun, era: string): EraMetrics | undefined => r.eras.find((e) => e.era === era);
const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
function q(xs: number[], p: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.min(s.length - 1, Math.floor(p * s.length))]!;
}
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const f1 = (x: number) => x.toFixed(1);
const days = (s: number) => `${(s / DAY).toFixed(2)} d`;

function table(title: string, header: string[], rows: string[][]): void {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  console.log(`\n${title}`);
  console.log(header.map((h, i) => h.padEnd(widths[i]!)).join("  "));
  for (const r of rows) console.log(r.map((c, i) => c.padEnd(widths[i]!)).join("  "));
}

/** Settings of the content to compare. */
function variants(): { name: string; content: Content }[] {
  const defense = (d: Partial<Content["defense"]>): Content => ({ ...content, defense: { ...content.defense, ...d } });
  return [
    { name: "as built (M6b)", content },
    { name: "no shields at the start of the Launch Pad", content: { ...content, shields: { ...content.shields, atUnlock: 0 } } },
    { name: "no daily limits (still 1 theft per absence)", content: defense({ maxRaidsPerWindow: 1e9, maxTheftsPerWindow: 1e9 }) },
    { name: "2 thefts a day, at most 3 raids a day", content: defense({ maxTheftsPerWindow: 2, maxRaidsPerWindow: 3 }) },
  ];
}

/** Being raided while away under each setting, against nobody raiding. */
async function incoming(): Promise<void> {
  const eras = ["launchPad", "orbit", "galaxy"];
  const base = await crowd("launchPad", "galaxy", withoutIncomingRaids(content));
  for (const v of variants()) {
    const result = await crowd("launchPad", "galaxy", v.content);
    const rows: string[][] = [];
    for (const p of PRESETS) {
      for (const era of eras) {
        const players = result.get(p.id)!;
        const ms = players.map((r) => eraOf(r, era)!).filter((e) => e?.m6);
        const lost = ms.map((e) => (e.m6!.offlineGross > 0 ? (e.m6!.stolen + e.m6!.damageLost) / e.m6!.offlineGross : 0));
        const damage = ms.map((e) => (e.m6!.offlineGross > 0 ? e.m6!.damageLost / e.m6!.offlineGross : 0));
        const offlineShare = base.get(p.id)!.map((r) => eraOf(r, era)!).map((e) => (e.earned > 0 ? e.depositEarned / e.earned : 0));
        const repairShare = ms.map((e) => (e.earned > 0 ? e.m6!.repairCost / e.earned : 0));
        const worst = ms.map((e) => e.m6!.worstShare);
        const raidedReturns = ms.map((e) => (e.m6!.returns > 0 ? e.m6!.returnsRaided / e.m6!.returns : 0));
        const repairHours = ms.filter((e) => e.m6!.repairs > 0).map((e) => e.m6!.repairHoursSum / e.m6!.repairs);
        const unaffordable = ms.reduce((n, e) => n + e.m6!.repairsUnaffordable, 0);
        const t = ms.map((e) => e.elapsed);
        const t0 = base.get(p.id)!.map((r) => eraOf(r, era)!.elapsed);
        rows.push([
          PRESET_NAMES[p.id]!,
          era,
          pct(mean(offlineShare)),
          `${pct(mean(lost))} (p90 ${pct(q(lost, 0.9))})`,
          pct(mean(damage)),
          `${pct(q(worst, 0.9))} / ${pct(Math.max(...worst))}`,
          pct(mean(raidedReturns)),
          `${f1(mean(ms.map((e) => e.m6!.thefts)))} (+${f1(mean(ms.map((e) => e.m6!.blocked)))} blocked)`,
          f1(mean(ms.map((e) => e.m6!.revenges))),
          `${pct(mean(repairShare))}`,
          `${f1(60 * mean(repairHours))} min`,
          String(unaffordable),
          `${days(q(t0, 0.5))} -> ${days(q(t, 0.5))} (${pct(q(t, 0.5) / q(t0, 0.5) - 1)})`,
          `p90 ${pct(q(t, 0.9) / q(t0, 0.9) - 1)}`,
        ]);
      }
    }
    table(
      `BEING RAIDED, ${v.name} (${runs} players per type)`,
      ["Type", "era", "offline share of income", "offline income lost, mean", "of it damage", "worst absence p90 / max", "returns with a loss", "thefts", "revenges", "repairs / income", "repair = minutes of damage", "unaffordable", "era time median", "era time"],
      rows,
    );
  }
}

/** Prints the study's tables. The question of the player's own raids left with M6a (the rules are in the game now). */
export async function m6Study(withContent: Content, settings: { runs: number; seed: number }): Promise<void> {
  content = withContent;
  ({ runs, seed } = settings);
  await incoming();
}
