import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { typicalStart } from "../core/eraStart";
import { presetJobs, runJob } from "./crowd";
import { incomingRaidTimes, stakedContent, type M6Rules } from "./m6";
import type { SimOptions } from "./simulate";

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
const options = (m6?: M6Rules, era = "launchPad"): SimOptions => ({
  content: CONTENT,
  seed: 7,
  mode: "fast",
  until: { kind: "era", era: "orbit" },
  start: typicalStart(era, CONTENT),
  ...(m6 ? { m6 } : {}),
});
const play = (preset: string, o: SimOptions, count = 5) => presetJobs(preset, count, o).map(runJob);

describe("M6 study rules (simulator only)", () => {
  it("raids come after the grace, at most one per block and at most maxThefts", () => {
    let n = 0;
    const random = () => [0, 0.9, 0.5, 0.2, 0.7, 0.1][n++ % 6]!;
    const times = incomingRaidTimes(10 * HOUR, { ...INCOMING, maxThefts: 4 }, random);
    expect(times.length).toBe(4);
    expect(times[0]).toBe(1800);
    times.forEach((t, k) => expect(t).toBeGreaterThanOrEqual(k * 2 * HOUR));
    expect(incomingRaidTimes(1700, INCOMING, () => 0.5)).toEqual([]);
    expect(incomingRaidTimes(10 * HOUR, { ...INCOMING, maxThefts: 1 }, () => 0.5)).toHaveLength(1);
  });

  it("a stake costs its energy and keeps 5 units per energy", () => {
    const safe = stakedContent(CONTENT, "safe", 9);
    expect(safe.raids.levels.find((l) => l.id === "safe")!.energy).toBe(9);
    expect(safe.raids.unitIncomeSeconds).toBe(CONTENT.raids.unitIncomeSeconds * 3);
    expect(CONTENT.raids.levels.find((l) => l.id === "safe")!.energy).toBe(3);
  });

  it("without the option nothing is measured, and with it the money still adds up", () => {
    const off = play("casual", options());
    expect(off.every((r) => r.eras.every((e) => e.m6 === undefined))).toBe(true);
    const on = play("casual", options({ incoming: INCOMING }));
    for (const run of on) {
      expect(run.brokenRules).toEqual([]);
      for (const e of run.eras) {
        const m = e.m6!;
        expect(m.thefts).toBeGreaterThan(0);
        expect(m.stolen + m.damageLost).toBeLessThanOrEqual(m.offlineGross);
        // Two thefts of at most 50% each, plus damage of at most half the absence's income.
        expect(m.worstShare).toBeLessThan(1);
      }
    }
  });

  it("is deterministic, and a shield blocks raids", () => {
    const rules = { incoming: { ...INCOMING, maxThefts: 1, shields: { perDay: 1, max: 3 } } };
    expect(play("idle", options(rules), 2)).toEqual(play("idle", options(rules), 2));
    expect(play("idle", options(rules), 2).some((r) => r.eras.some((e) => e.m6!.blocked > 0))).toBe(true);
  });

  it("with a rest, at most one raid per rest", () => {
    const rest = 3600;
    const runs = play("optimizer", options({ ownRaids: { restSeconds: rest, energyPerRaid: 3, stakes: [1, 2, 3], stakeChoice: "biggest" } }, "workshop"), 3);
    for (const run of runs) {
      expect(run.brokenRules).toEqual([]);
      for (const e of run.eras) expect(e.m6!.raids).toBeLessThanOrEqual(Math.ceil(e.elapsed / rest) + 1);
    }
  });
});
