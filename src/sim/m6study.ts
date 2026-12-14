/**
 * The M6 study (docs/milestones/M6-sim.md): being raided (1 or 2 thefts per absence) and the player's own raids with a rest.
 * Run: `npm run sim -- --m6-study all|incoming|own [--runs 1000] [--seed 1] [--set path=value ...]`. Deterministic for the same arguments. The rules it tries are
 * assumptions in src/sim/m6.ts, not game rules.
 */
import type { Content } from "../content";
import { typicalStart } from "../core/eraStart";
import { presetJobs, runCrowd } from "./crowd";
import type { M6Rules } from "./m6";
import type { CrowdRun, EraMetrics } from "./metrics";
import { PRESETS, PRESET_NAMES } from "./players";
import type { SimOptions } from "./simulate";

const DAY = 86400;
const HOUR = 3600;

const INCOMING: NonNullable<M6Rules["incoming"]> = {
  era: "launchPad",
  graceSeconds: 1800,
  everySeconds: 2 * HOUR,
  maxThefts: 2,
  chance: 1,
  stealShare: [0.3, 0.5],
  damageOutput: 0.5,
  repairShare: 0.15,
};

const own = (restSeconds: number, stakeChoice: "plain" | "biggest"): NonNullable<M6Rules["ownRaids"]> => ({
  restSeconds,
  energyPerRaid: 3,
  stakes: [1, 2, 3],
  stakeChoice,
});

/** Set by m6Study for one run. */
let content: Content;
let runs = 0;
let seed = 0;

async function crowd(era: string, until: string, m6: M6Rules): Promise<Map<string, CrowdRun[]>> {
  const options: SimOptions = { content, seed, mode: "fast", until: { kind: "era", era: until }, start: typicalStart(era, content), m6 };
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

/** Question 1: thefts while away, at most 1 or 2 per absence, against nobody raiding. */
async function incoming(): Promise<void> {
  const eras = ["launchPad", "orbit", "galaxy"];
  const base = await crowd("launchPad", "galaxy", {});
  const variants = [
    { name: "at most 1", rules: { incoming: { ...INCOMING, maxThefts: 1 } } },
    { name: "at most 2", rules: { incoming: { ...INCOMING, maxThefts: 2 } } },
    { name: "at most 1 (only half of the allowed raids come)", rules: { incoming: { ...INCOMING, maxThefts: 1, chance: 0.5 } } },
    { name: "at most 1, with 1 free shield a day (max 3)", rules: { incoming: { ...INCOMING, maxThefts: 1, shields: { perDay: 1, max: 3 } } } },
    { name: "at most 1, with 1 free shield a day (max 3), at most 2 raids a day", rules: { incoming: { ...INCOMING, maxThefts: 1, shields: { perDay: 1, max: 3 }, maxPerDay: 2 } } },
    { name: "at most 2, with 1 free shield a day (max 3)", rules: { incoming: { ...INCOMING, maxThefts: 2, shields: { perDay: 1, max: 3 } } } },
  ];
  for (const v of variants) {
    const result = await crowd("launchPad", "galaxy", v.rules);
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
          `${f1(mean(ms.map((e) => e.m6!.thefts)))}${v.rules.incoming?.shields ? ` (+${f1(mean(ms.map((e) => e.m6!.blocked)))} blocked)` : ""}`,
          `${pct(mean(repairShare))}`,
          `${f1(60 * mean(repairHours))} min`,
          String(unaffordable),
          `${days(q(t0, 0.5))} -> ${days(q(t, 0.5))} (${pct(q(t, 0.5) / q(t0, 0.5) - 1)})`,
          `p90 ${pct(q(t, 0.9) / q(t0, 0.9) - 1)}`,
        ]);
      }
    }
    table(
      `BEING RAIDED, ${v.name} theft(s) per absence (${runs} players per type)`,
      ["Type", "era", "offline share of income", "offline income lost, mean", "of it damage", "worst absence p90 / max", "returns with a loss", "thefts", "repairs / income", "repair = minutes of damage", "unaffordable", "era time median", "era time"],
      rows,
    );
  }
}

/** Question 2: one raid, then a rest, with stakes; against today's raids in a row. */
async function ownRaids(): Promise<void> {
  const eras = ["workshop", "factory", "launchPad", "orbit", "galaxy"];
  const variants: { name: string; rules: M6Rules }[] = [
    { name: "today", rules: {} },
    { name: "rest 30m, stakes", rules: { ownRaids: own(1800, "biggest") } },
    { name: "rest 1h, stakes", rules: { ownRaids: own(3600, "biggest") } },
    { name: "rest 2h, stakes", rules: { ownRaids: own(7200, "biggest") } },
    { name: "rest 1h, plain only", rules: { ownRaids: own(3600, "plain") } },
  ];
  const summary: string[][] = [];
  for (const v of variants) {
    const result = await crowd("workshop", "galaxy", v.rules);
    const perEra: string[][] = [];
    for (const p of PRESETS) {
      const players = result.get(p.id)!;
      const all = players.flatMap((r) => eras.map((era) => eraOf(r, era)!));
      const perDay = (e: EraMetrics, x: number) => x / Math.max(e.elapsed / DAY, 1e-9);
      const share = all.map((e) => (e.earned > 0 ? e.raidsEarned / e.earned : 0));
      const firstGalaxy = players.map((r) => eras.reduce((s, era) => s + eraOf(r, era)!.elapsed, 0));
      summary.push([
        v.name,
        PRESET_NAMES[p.id]!,
        f1(mean(all.map((e) => perDay(e, e.m6!.raids)))),
        `${pct(mean(share))} (p10 ${pct(q(share, 0.1))}, p90 ${pct(q(share, 0.9))})`,
        f1(mean(all.map((e) => perDay(e, e.m6!.energyWasted)))),
        `${days(q(firstGalaxy, 0.1))} / ${days(q(firstGalaxy, 0.5))} / ${days(q(firstGalaxy, 0.9))}`,
      ]);
      for (const era of eras) {
        const ms = players.map((r) => eraOf(r, era)!);
        const sh = ms.map((e) => (e.earned > 0 ? e.raidsEarned / e.earned : 0));
        perEra.push([PRESET_NAMES[p.id]!, era, f1(mean(ms.map((e) => perDay(e, e.m6!.raids)))), pct(mean(sh)), f1(mean(ms.map((e) => perDay(e, e.m6!.energyWasted))))]);
      }
    }
    table(`OWN RAIDS per era: ${v.name}`, ["Type", "era", "raids/day", "share of income", "energy wasted/day"], perEra);
  }
  table(
    `OWN RAIDS, all eras from the Workshop to the first Galaxy (${runs} players per type)`,
    ["Variant", "Type", "raids/day", "share of income (mean over eras)", "energy wasted/day", "Workshop to first Galaxy p10 / median / p90"],
    summary,
  );
}

/** Prints the study's tables. `only`: one of the two questions. */
export async function m6Study(withContent: Content, settings: { runs: number; seed: number; only: "all" | "incoming" | "own" }): Promise<void> {
  content = withContent;
  ({ runs, seed } = settings);
  if (settings.only !== "own") await incoming();
  if (settings.only !== "incoming") await ownRaids();
}
