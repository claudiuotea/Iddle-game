import { describe, expect, it } from "vitest";
import { CONTENT as LIVE } from "../content";
import { CONTENT } from "../content/fixture";
import { AGREEMENT_LIMITS, LATER_ERA_LIMITS, compareLaterEra, compareRuns } from "./compare";
import { presetJobs, runJob } from "./crowd";
import { playedEras, type PlayedEra } from "./metrics";
import { PRESETS } from "./players";
import type { SimOptions } from "./simulate";
import { typicalStart } from "../core/eraStart";
import { slowed } from "./testing";

const PLAYERS = 100;
const GARAGE = CONTENT.eras[0]!;
const crowd = (preset: string, mode: SimOptions["mode"], players = PLAYERS) =>
  playedEras(presetJobs(preset, players, { content: slowed(CONTENT), seed: 1, mode, until: { kind: "era", era: "garage" } }).map(runJob), GARAGE.id);

describe("fast against exact (§3.8)", () => {
  // Small crowds: medians within 5%. The full comparison with 1,000 players is `npm run sim -- --compare`.
  for (const { id } of PRESETS) {
    it(`agrees for 100 ${id} players: medians, first mechanic, tap share (M3 AC 17)`, () => {
      const limits = { ...AGREEMENT_LIMITS, goalActive: 0.05, goalElapsed: 0.05, unlockMedian: 0.05 };
      const rows = compareRuns(crowd(id, "exact"), crowd(id, "fast"), GARAGE, limits);
      const checked = rows.filter((r) => r.label.includes("median") || r.label.startsWith("first mechanic"));
      expect(checked).toHaveLength(6);
      expect(checked.filter((r) => !r.ok)).toEqual([]);
    });
  }

  it("reports every §3.8 value and fails when fast mode drifts", () => {
    const exact = crowd("active", "exact", 20);
    expect(compareRuns(exact, exact, GARAGE).every((r) => r.ok && r.difference === 0)).toBe(true);
    expect(compareRuns(exact, exact, GARAGE)).toHaveLength(17);

    const drift = (change: (r: PlayedEra) => Partial<PlayedEra>) => compareRuns(exact, exact.map((r) => ({ ...r, ...change(r) })), GARAGE).filter((r) => !r.ok).map((r) => r.label);
    // The shares too fast or too slow are left out: one of 20 players near the edge of the target changes them.
    expect(drift((r) => ({ goalActive: r.goalActive! * 1.04 })).filter((label) => !label.startsWith("share"))).toEqual([
      "goal, active time, p10",
      "goal, active time, median",
      "goal, active time, p90",
      "same player, goal active time",
    ]);
    expect(drift((r) => ({ tapEarned: r.tapEarned + 0.02 * r.earned }))).toEqual(["income from taps, median"]);
    expect(drift((r) => ({ goalActive: null, goalElapsed: null, seed: r.seed }))).toContain("share too slow");
    const lateMechanic = (r: PlayedEra) => ({ timeline: r.timeline.map((e) => (e.what.startsWith("mechanic") ? { ...e, active: e.active + 0.1 } : e)) });
    expect(drift(lateMechanic)).toEqual(["first mechanic, players that differ"]);
    expect(() => compareRuns(exact, exact.slice(1), GARAGE)).toThrow();
  });
});

describe("fast against exact in later eras (M4a §5.3)", () => {
  // A small version on the live numbers. The full one: `npm run sim -- --compare --era <era>`, 200 players of all six types.
  const SMALL = 100;
  /** Small crowds: medians within 5%, as for the Garage above. The rest is as in the full check. */
  const LIMITS = { ...LATER_ERA_LIMITS, active: { ...LATER_ERA_LIMITS.active, median: 0.05 } };
  const laterEra = (era: string, preset: string, mode: SimOptions["mode"]) => {
    const options: SimOptions = { content: LIVE, seed: 1, mode, until: { kind: "era", era }, start: typicalStart(era, LIVE) };
    return playedEras(presetJobs(preset, SMALL, options).map(runJob), era);
  };

  for (const eraId of ["workshop", "orbit"]) {
    const era = LIVE.eras.find((e) => e.id === eraId)!;
    it.each(["active", "casual", "impulsive"])(`${eraId}: agrees for ${SMALL} %s players (AC 18)`, (preset) => {
      const rows = compareLaterEra(laterEra(eraId, preset, "exact"), laterEra(eraId, preset, "fast"), era, LIMITS);
      expect(rows).toHaveLength(11);
      expect(rows.filter((r) => !r.ok)).toEqual([]);
    });
  }

  it("fails when fast mode drifts; only a mechanic after the 10 exact minutes may differ", () => {
    const era = LIVE.eras[1]!;
    const exact = laterEra("workshop", "casual", "fast").slice(0, 20);
    const drift = (change: (r: PlayedEra) => Partial<PlayedEra>) => compareLaterEra(exact, exact.map((r) => ({ ...r, ...change(r) })), era).filter((r) => !r.ok).map((r) => r.label);
    expect(drift(() => ({}))).toEqual([]);
    expect(drift((r) => ({ goalActive: r.goalActive! * 1.04 }))).toEqual(["era length, active, median"]);
    expect(drift((r) => ({ goalElapsed: r.goalElapsed! * 1.11 }))).toEqual(["era length, elapsed, p10", "era length, elapsed, median", "era length, elapsed, p90"]);
    expect(drift((r) => ({ visitsWithPurchase: r.visitsWithPurchase - (r.player % 10 === 0 ? 1 : 0) }))).toEqual(["visits without a purchase"]);
    const mechanicAt = (from: number, to: number) => {
      const at = (active: number) => exact.map((r) => ({ ...r, timeline: r.timeline.map((e) => (e.what.startsWith("mechanic") ? { ...e, active } : e)) }));
      return compareLaterEra(at(from), at(to), era).filter((r) => !r.ok).map((r) => r.label);
    };
    expect(mechanicAt(599, 601)).toEqual(["first mechanic, players that differ"]);
    expect(mechanicAt(601, 605)).toEqual([]);
  });
});
