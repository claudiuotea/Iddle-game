import { describe, expect, it } from "vitest";
import { CONTENT } from "../content/fixture";
import { AGREEMENT_LIMITS, compareRuns } from "./compare";
import { presetJobs, runJob } from "./crowd";
import type { CrowdRun } from "./metrics";
import { PRESETS } from "./players";
import type { SimOptions } from "./simulate";
import { slowed } from "./testing";

const PLAYERS = 100;
const crowd = (preset: string, mode: SimOptions["mode"], players = PLAYERS) =>
  presetJobs(preset, players, { content: slowed(CONTENT), seed: 1, mode, until: { kind: "goal" } }).map(runJob);

describe("fast against exact (§3.8)", () => {
  // Small crowds: medians within 5%. The full comparison with 1,000 players is `npm run sim -- --compare`.
  for (const { id } of PRESETS) {
    it(`agrees for 100 ${id} players: medians, first mechanic, tap share (M3 AC 17)`, () => {
      const limits = { ...AGREEMENT_LIMITS, goalActive: 0.05, goalElapsed: 0.05, unlockMedian: 0.05 };
      const rows = compareRuns(crowd(id, "exact"), crowd(id, "fast"), limits);
      const checked = rows.filter((r) => r.label.includes("median") || r.label.startsWith("first mechanic"));
      expect(checked).toHaveLength(6);
      expect(checked.filter((r) => !r.ok)).toEqual([]);
    });
  }

  it("reports every §3.8 value and fails when fast mode drifts", () => {
    const exact = crowd("active", "exact", 20);
    expect(compareRuns(exact, exact).every((r) => r.ok && r.difference === 0)).toBe(true);
    expect(compareRuns(exact, exact)).toHaveLength(17);

    const drift = (change: (r: CrowdRun) => Partial<CrowdRun>) => compareRuns(exact, exact.map((r) => ({ ...r, ...change(r) }))).filter((r) => !r.ok).map((r) => r.label);
    expect(drift((r) => ({ goalActive: r.goalActive! * 1.04 }))).toEqual([
      "goal, active time, p10",
      "goal, active time, median",
      "goal, active time, p90",
      "same player, goal active time",
    ]);
    expect(drift((r) => ({ tapEarned: r.tapEarned + 0.02 * r.earned }))).toEqual(["income from taps, median"]);
    expect(drift((r) => ({ goalActive: null, goalElapsed: null, seed: r.seed }))).toContain("share too slow");
    const lateMechanic = (r: CrowdRun) => ({ timeline: r.timeline.map((e) => (e.what.startsWith("mechanic") ? { ...e, active: e.active + 0.1 } : e)) });
    expect(drift(lateMechanic)).toEqual(["first mechanic, players that differ"]);
    expect(() => compareRuns(exact, exact.slice(1))).toThrow();
  });
});
