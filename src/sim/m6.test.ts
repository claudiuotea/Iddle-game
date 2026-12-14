import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { typicalStart } from "../core/eraStart";
import { presetJobs, runJob } from "./crowd";
import { withoutIncomingRaids } from "./m6";
import type { RecordedAction, SimOptions } from "./simulate";
import { simulatePlayer } from "./simulate";
import { findPreset } from "./players";

const options = (m6: boolean, content = CONTENT): SimOptions => ({
  content,
  seed: 7,
  mode: "fast",
  until: { kind: "era", era: "orbit" },
  start: typicalStart("launchPad", content),
  m6,
});
const play = (preset: string, o: SimOptions, count = 5) => presetJobs(preset, count, o).map(runJob);

describe("being raided in the simulator (M6b §3.9: the game's rules, measured)", () => {
  it("measures only with the option, and with it the money still adds up and the losses fit the income", () => {
    const off = play("casual", options(false));
    expect(off.every((r) => r.eras.every((e) => e.m6 === undefined))).toBe(true);
    const on = play("casual", options(true));
    // The measurement doesn't change the game: the same players, the same results.
    expect(on.map((r) => r.total)).toEqual(off.map((r) => r.total));
    for (const run of on) {
      expect(run.brokenRules).toEqual([]);
      for (const e of run.eras) {
        const m = e.m6!;
        expect(m.thefts + m.blocked).toBeGreaterThan(0);
        expect(m.stolen + m.damageLost).toBeLessThanOrEqual(m.offlineGross);
        expect(m.worstShare).toBeLessThan(1);
        // The thefts of one absence never take more than the top of the absence cap (user decision 2026-12-15).
        expect(m.worstTheftShare).toBeLessThanOrEqual(CONTENT.defense.absenceTheftCap[1] + 1e-9);
        expect(m.worstTheftShare).toBeLessThanOrEqual(m.worstShare);
      }
    }
  });

  it("nobody is raided without the rules, and the deposit then earns what offlineGross says", () => {
    const none = play("idle", options(true, withoutIncomingRaids(CONTENT)), 2);
    for (const e of none.flatMap((r) => r.eras)) {
      expect(e.m6!).toMatchObject({ thefts: 0, blocked: 0, stolen: 0, damageLost: 0, repairs: 0, revenges: 0 });
      expect(e.m6!.offlineGross).toBeCloseTo(e.depositEarned, -Math.floor(Math.log10(e.depositEarned)) + 6);
    }
  });

  it("players repair, take revenge with their bag rule, and are deterministic", () => {
    const record: RecordedAction[] = [];
    const run = simulatePlayer(findPreset("idle"), { ...options(true), seed: 3 }, record);
    expect(run.brokenRules).toEqual([]);
    expect(record.some((a) => a.kind === "repair")).toBe(true);
    expect(record.some((a) => a.kind === "raid" && typeof a.step === "object" && "revenge" in a.step)).toBe(true);
    const m = run.eras.map((e) => e.m6!);
    expect(m.reduce((n, x) => n + x.repairs, 0)).toBe(record.filter((a) => a.kind === "repair").length);
    expect(simulatePlayer(findPreset("idle"), { ...options(true), seed: 3 })).toEqual(run);
  });
});
