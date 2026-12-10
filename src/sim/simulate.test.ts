import { describe, expect, it, vi } from "vitest";
import { CONTENT as FIXTURE } from "../content/fixture";
import { tapLine } from "../core/actions";
import { tick } from "../core/production";
import { applyPurchase } from "../core/purchases";
import { createInitialState } from "../core/state";
import { ok } from "../core/testing";
import { patchContent } from "./patch";
import { PRESETS, findPreset, playerSeed, type PlayerTraits } from "./players";
import { simulatePlayer, type RecordedAction, type SimOptions } from "./simulate";
import { slowed, withFirstEra } from "./testing";

/** The live content must never be used by the simulator: any access throws (M3 AC 11). */
vi.mock("../content", () => ({
  CONTENT: new Proxy({}, {
    get: (_target, key) => {
      throw new Error(`the simulator read the default content (${String(key)})`);
    },
  }),
}));

const SLOW = slowed(FIXTURE);
const MODES = ["fast", "exact"] as const;

function play(preset: string | PlayerTraits, player: number, changes: Partial<SimOptions> = {}, record?: RecordedAction[]) {
  const traits = typeof preset === "string" ? findPreset(preset) : preset;
  const seed = playerSeed(1, traits.id, player);
  return withFirstEra(simulatePlayer(traits, { content: SLOW, seed, mode: "fast", until: { kind: "goal" }, ...changes }, record));
}

describe("simulatePlayer", () => {
  it("plays every preset to the goal with the injected content only, in both modes (M3 AC 11, 14)", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        const r = play(id, 0, { mode });
        expect(r).toMatchObject({ preset: id, finished: true });
        expect(r.goalActive).toBeLessThanOrEqual(r.goalElapsed!);
        expect(r.coins).toBeGreaterThanOrEqual(1_500_000);
      }
    }
  });

  it("uses the numbers of the content: a cheaper goal comes sooner (M3 AC 11)", () => {
    const cheap = patchContent(SLOW, "eras.garage.goal.cost", 300_000);
    expect(play("active", 0, { content: cheap }).goalActive!).toBeLessThan(play("active", 0).goalActive!);
  });

  it("gives the same result for the same seed, and different players for different seeds", () => {
    expect(play("casual", 3)).toEqual(play("casual", 3));
    expect(play("casual", 4).goalElapsed).not.toBe(play("casual", 3).goalElapsed);
  });

  it("money adds up: final coins + spent = earned, at the goal and at the end (M3 AC 12)", () => {
    for (const { id } of PRESETS) {
      for (const mode of MODES) {
        for (const until of [{ kind: "goal" } as const, { kind: "days", days: 2 } as const]) {
          if (mode === "exact" && until.kind === "days" && id === "optimizer") continue; // slow, adds nothing
          const r = play(id, 1, { mode, until });
          for (const m of [r, r.total]) expect(Math.abs(m.coins + m.spent - m.earned)).toBeLessThanOrEqual(1e-6 * m.earned);
        }
      }
    }
  });

  it("a player who never taps for speed still gets the first mechanic (M3 AC 13)", () => {
    for (const mode of MODES) {
      for (let player = 0; player < 10; player++) {
        const r = play("idle", player, { mode });
        expect(r.timeline.some((e) => e.what.startsWith("mechanic "))).toBe(true);
        expect(r.tapEarned).toBe(0);
      }
    }
  });

  it("never has more than 10 accepted taps in any second (M3 AC 13)", () => {
    for (let player = 0; player < 5; player++) {
      const record: RecordedAction[] = [];
      play("optimizer", player, { mode: "exact" }, record);
      const taps = record.filter((a) => a.kind === "tap").map((a) => a.atSeconds);
      expect(taps.length).toBeGreaterThan(1000);
      for (let i = 10; i < taps.length; i++) expect(taps[i]! - taps[i - 10]!).toBeGreaterThanOrEqual(1 - 1e-9);
    }
  });

  it("never averages more than 10 taps per second in fast mode (M3 AC 13)", () => {
    const frantic: PlayerTraits = { ...findPreset("optimizer"), id: "frantic", tapsPerSecond: 50 };
    for (const mode of MODES) {
      const r = play(frantic, 0, { mode });
      expect(r.total.taps).toBeLessThanOrEqual(10 * (r.total.activeSeconds + 1));
      expect(r.total.taps).toBeGreaterThan(8 * r.total.activeSeconds);
    }
  });

  it("exact mode is the game: replaying its recorded actions in small steps gives the same state (§8.3)", () => {
    const record: RecordedAction[] = [];
    const r = play("active", 0, { mode: "exact" }, record);
    let s = createInitialState(r.seed, SLOW);
    const advanceTo = (time: number) => {
      const gap = time - s.elapsedSeconds;
      const steps = Math.ceil(gap / 0.05);
      for (let i = 0; i < steps; i++) s = tick(s, gap / steps, SLOW);
    };
    for (const action of record) {
      advanceTo(action.atSeconds);
      s = ok(action.kind === "tap" ? tapLine(s, action.lineId, SLOW) : applyPurchase(s, action.option, SLOW));
    }
    advanceTo(r.goalElapsed!);
    expect(Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, l.level]))).toEqual(r.levels);
    expect(Math.abs(s.coins - r.coins)).toBeLessThanOrEqual(1e-6 * r.coins);
    expect(record.length).toBeGreaterThan(1000);
  });

  it("stops at the limits and reports the goal as not reached (M3 AC 14)", () => {
    const impossible = patchContent(SLOW, "eras.garage.goal.cost", 1e30);
    const sitting = play("active", 0, { content: impossible });
    expect(sitting).toMatchObject({ finished: false, goalActive: null, goalElapsed: null });
    expect(sitting.total.activeSeconds).toBeCloseTo(3 * 3600, 3);
    const visits = play("idle", 0, { content: impossible });
    expect(visits.finished).toBe(false);
    expect(visits.total.elapsedSeconds).toBeLessThanOrEqual(7 * 86_400 + 1);
    expect(visits.total.elapsedSeconds).toBeGreaterThan(5 * 86_400);
  });

  it("plays on after the goal with --days; everything up to the goal stays the same", () => {
    for (const id of ["active", "casual"]) {
      const untilGoal = play(id, 2);
      const days = play(id, 2, { until: { kind: "days", days: 5 } });
      expect({ ...days, total: null }).toEqual({ ...untilGoal, total: null });
      expect(days.total.elapsedSeconds).toBeCloseTo(5 * 86_400, 0);
      expect(days.total.visits).toBeGreaterThan(untilGoal.visits);
      expect(days.total.purchases).toBeGreaterThan(untilGoal.total.purchases);
    }
  });

  it("emits the game's analytics events (M3 AC 21)", () => {
    for (const mode of MODES) {
      const { analytics, returns, timeline } = play("casual", 0, { mode });
      expect(analytics).toMatchObject({ first_tap: 1, first_mechanic: 1 });
      const bought = (kind: string) => timeline.filter((e) => e.what.startsWith(kind)).length;
      expect(analytics.line_unlocked).toBe(bought("unlock "));
      expect(analytics.shop_item_bought).toBe(bought("shop "));
      expect(returns.count).toBeGreaterThan(0);
      expect(analytics.offline_return).toBe(returns.count);
      expect(analytics.deposit_collected).toBeGreaterThan(0);
      expect(analytics.session_start).toBe(returns.count + 1);
    }
  });

  it("counts time, visits and stalls consistently", () => {
    for (let player = 0; player < 10; player++) {
      const r = play("impulsive", player);
      // The waits before each meaningful purchase and before the goal add up to the active time.
      const waited = r.timeline.reduce((sum, e) => sum + e.waited, 0);
      const last = r.timeline[r.timeline.length - 1]!;
      expect(waited).toBeCloseTo(last.active, 6);
      expect(r.longestStall.seconds).toBeCloseTo(Math.max(...r.timeline.map((e) => e.waited), r.goalActive! - last.active), 6);
      expect(r.visitsWithPurchase).toBeLessThanOrEqual(r.visits);
      expect(r.income).toHaveLength(Math.floor(r.goalActive! / 120));
      expect(r.depositEarned).toBeLessThanOrEqual(r.earned);
    }
  });

  it("one-sitting presets reach the goal in the first visit", () => {
    for (const id of ["active", "optimizer"]) {
      const r = play(id, 0);
      expect(r.visits).toBe(1);
      expect(r.goalElapsed).toBeCloseTo(r.goalActive!, 6);
      expect(r.returns.count).toBe(0);
    }
  });
});
