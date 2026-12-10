import { describe, expect, it, vi } from "vitest";
import { tapLine } from "./actions";
import {
  PROGRESS_EPSILON,
  advanceProduction,
  incomePerSecond,
  lineStats,
  splitProgress,
  tapProgress,
  tick,
  tickWithEvents,
  tickWithPlay,
  type SteadyPlay,
} from "./production";
import { createRng } from "./rng";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const level = (s: GameState, lineId: string, lv: number) => withLineFields(s, lineId, { level: lv });
const automate = (s: GameState, lineId: string, lv: number) =>
  withLineFields(s, lineId, { level: lv, hasMechanic: true, repairing: true });

describe("lineStats", () => {
  it("scales pay with level (AC 8)", () => {
    const s = level(level(createInitialState(1), "bicycle", 3), "scooter", 2);
    expect(lineStats(s, "bicycle").payPerRepair).toBe(6);
    expect(lineStats(s, "scooter").payPerRepair).toBe(80);
  });

  it("halves the repair time at each milestone (AC 9)", () => {
    const s = createInitialState(1);
    const time = (lv: number) => lineStats(level(s, "bicycle", lv), "bicycle").repairSeconds;
    expect(time(9)).toBe(1.5);
    expect(time(10)).toBe(0.75);
    expect(time(25)).toBe(0.375);
    expect(time(50)).toBe(0.1875);
    expect(time(100)).toBe(0.09375);
    expect(time(200)).toBe(0.046875);
    expect(lineStats(level(s, "scooter", 10), "scooter").repairSeconds).toBe(2);
  });

  it("gives zero for unknown lines", () => {
    expect(lineStats(createInitialState(1), "rocket")).toEqual({ repairSeconds: 0, payPerRepair: 0, incomePerSecond: 0 });
  });
});

describe("incomePerSecond (AC 15)", () => {
  it("sums payPerRepair / repairSeconds over automated lines only", () => {
    let s = automate(createInitialState(1), "bicycle", 12);
    s = automate(s, "scooter", 3);
    s = level(s, "motorbike", 4); // manual
    const expected = (2 * 12) / 0.75 + (40 * 3) / 4;
    expect(incomePerSecond(s)).toBeCloseTo(expected, 12);
    expect(lineStats(s, "motorbike").incomePerSecond).toBe(0);
  });

  it("is 0 in a new game", () => {
    expect(incomePerSecond(createInitialState(1))).toBe(0);
  });
});

describe("tick", () => {
  it("earns nothing on a new game (AC 2)", () => {
    const s = tick(createInitialState(1), 60);
    expect(s.coins).toBe(0);
    expect(s.lines.bicycle!.repairing).toBe(false);
  });

  it("pays a manual repair once and goes idle (AC 3)", () => {
    let s = ok(tapLine(createInitialState(1), "bicycle"));
    s = tick(s, 1.5);
    expect(s.coins).toBe(2);
    expect(s.stats.coinsEarnedThisRun).toBe(2);
    expect(s.lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 1 });
    s = tick(s, 60);
    expect(s.coins).toBe(2);
  });

  it("completes at most one manual repair per tick, however large dt is (AC 12)", () => {
    const s = ok(tapLine(level(createInitialState(1), "bicycle", 300), "bicycle"));
    for (const dt of [1, 100, 1e9]) {
      const next = tick(s, dt);
      expect(next.lines.bicycle!.repairsCompleted).toBe(1);
      expect(next.coins).toBe(600);
    }
  });

  it("keeps a manual repair's partial progress", () => {
    const s = tick(ok(tapLine(createInitialState(1), "bicycle")), 0.75);
    expect(s.lines.bicycle!.progress).toBeCloseTo(0.5, 12);
    expect(s.lines.bicycle!.repairing).toBe(true);
  });

  it("counts progress within PROGRESS_EPSILON of a whole repair as complete", () => {
    expect(splitProgress(0.9999999999999999)).toEqual({ completions: 1, progress: 0 });
    expect(splitProgress(2.9999999999999996)).toEqual({ completions: 3, progress: 0 });
    expect(splitProgress(1.25)).toEqual({ completions: 1, progress: 0.25 });
    expect(splitProgress(1 - 10 * PROGRESS_EPSILON).completions).toBe(0);
    // Automated line one float step short of a repair: it pays now, not on the next frame.
    const s = withLineFields(automate(createInitialState(1), "bicycle", 5), "bicycle", { progress: 0.9999999999999999 });
    expect(tick(s, 0).lines.bicycle).toMatchObject({ progress: 0, repairsCompleted: 1 });
    // Manual line: the same.
    const m = withLineFields(createInitialState(1), "bicycle", { repairing: true, progress: 0.9999999999999999 });
    expect(tick(m, 0).lines.bicycle).toMatchObject({ repairing: false, repairsCompleted: 1 });
  });

  it("runs automated lines without taps", () => {
    const s = tick(automate(createInitialState(1), "bicycle", 5), 15);
    expect(s.coins).toBe(100);
    expect(s.lines.bicycle!.repairsCompleted).toBe(10);
  });

  it("gives the same coins for one big step and many small ones (AC 11)", () => {
    let s = automate(createInitialState(1), "bicycle", 37);
    s = automate(s, "scooter", 12);
    s = automate(s, "motorbike", 3);
    s = { ...s, shopOwned: ["proWrench", "fastPump"] };
    const big = tick(s, 3600);
    let small = s;
    for (let i = 0; i < 216_000; i++) small = tick(small, 1 / 60);
    const onePayPerLine = ["bicycle", "scooter", "motorbike"].reduce((sum, id) => sum + lineStats(s, id).payPerRepair, 0);
    expect(Math.abs(big.coins - small.coins)).toBeLessThanOrEqual(onePayPerLine);
    for (const id of ["bicycle", "scooter", "motorbike"]) {
      expect(Math.abs(big.lines[id]!.repairsCompleted - small.lines[id]!.repairsCompleted)).toBeLessThanOrEqual(1);
    }
  });

  it("handles a huge dt in constant time (AC 11)", () => {
    let s = automate(createInitialState(1), "bicycle", 200);
    s = automate(s, "scooter", 100);
    tick(s, 1e7); // warm up
    const start = performance.now();
    const next = tick(s, 1e7);
    expect(performance.now() - start).toBeLessThan(5);
    expect(next.lines.bicycle!.progress).toBeGreaterThanOrEqual(0);
    expect(next.lines.bicycle!.progress).toBeLessThan(1);
  });

  it("does not change locked lines or idle manual lines", () => {
    const s = createInitialState(1);
    const { state, earned } = advanceProduction(s, 1000);
    expect(earned).toBe(0);
    expect(state.lines).toEqual(s.lines);
  });

  it("advanceProduction reports earnings without adding them to coins", () => {
    const s = automate(createInitialState(1), "bicycle", 5);
    const { state, earned } = advanceProduction(s, 15);
    expect(earned).toBe(100);
    expect(state.coins).toBe(0);
    expect(state.elapsedSeconds).toBe(0);
  });
});

describe("tickWithPlay (simulator only)", () => {
  const NO_PLAY: SteadyPlay = { taps: null, restartSeconds: {} };
  const taps = (lineId: string, count: number, restartSeconds: Record<string, number> = {}): SteadyPlay => ({ taps: { lineId, count }, restartSeconds });

  it("without taps and restarts equals tickWithEvents (M3 AC 18)", () => {
    const rng = createRng(2);
    for (let i = 0; i < 500; i++) {
      let s = createInitialState(i);
      for (const id of ["bicycle", "scooter", "motorbike"]) {
        const hasMechanic = rng.next() < 0.5;
        s = withLineFields(s, id, { level: rng.int(0, 60), hasMechanic, repairing: hasMechanic || rng.next() < 0.5, progress: rng.next() });
      }
      const dt = 10 ** (rng.next() * 6 - 2);
      const { state, events, tapEarned } = tickWithPlay(deepFreeze(s), dt, NO_PLAY);
      expect({ state, events }).toEqual(tickWithEvents(s, dt));
      expect(tapEarned).toBe(0);
    }
  });

  it("taps on an automated line earn what real taps at the same times earn, within one repair's pay (M3 AC 18)", () => {
    const rng = createRng(3);
    for (let i = 0; i < 100; i++) {
      const s = { ...automate(createInitialState(i), "bicycle", rng.int(5, 60)), shopOwned: i % 2 === 0 ? ["tapGloves"] : [] };
      const dt = rng.int(5, 120);
      const count = rng.int(1, dt * 5);
      let real = s;
      for (let t = 0; t < count; t++) real = ok(tapLine(tick(real, dt / count), "bicycle"));
      const { state, tapEarned } = tickWithPlay(s, dt, taps("bicycle", count));
      const pay = lineStats(s, "bicycle").payPerRepair;
      expect(Math.abs(state.coins - real.coins)).toBeLessThanOrEqual(pay * (1 + 1e-9));
      expect(state.stats.totalTaps).toBe(real.stats.totalTaps);
      expect(state.elapsedSeconds).toBeCloseTo(real.elapsedSeconds, 6);
      expect(tapEarned).toBeCloseTo(count * tapProgress(s) * pay, 6);
    }
  });

  it("cuts taps to taps.maxPerSecond on average, and ignores taps on locked lines", () => {
    const s = automate(createInitialState(1), "bicycle", 5);
    expect(tickWithPlay(s, 10, taps("bicycle", 500)).state).toEqual(tickWithPlay(s, 10, taps("bicycle", 100)).state);
    expect(tickWithPlay(s, 10, taps("bicycle", 500)).state.stats.totalTaps).toBe(100);
    expect(tickWithPlay(s, 10, taps("scooter", 50)).state).toEqual(tick(s, 10));
    expect(() => tickWithPlay(s, 10, taps("bicycle", 1.5))).toThrow(RangeError);
    expect(() => tickWithPlay(s, 10, taps("bicycle", -1))).toThrow(RangeError);
  });

  it("restarts a manual line: repair, idle, repair, idle", () => {
    // Bicycle: 1.5 s repair + 0.5 s idle = 2 s per $2.
    const started = withLineFields(createInitialState(1), "bicycle", { repairing: true });
    const restart: SteadyPlay = { taps: null, restartSeconds: { bicycle: 0.5 } };
    const after = (s: GameState, dt: number) => tickWithPlay(deepFreeze(s), dt, restart).state;
    expect(after(started, 20).coins).toBe(20);
    expect(after(started, 20).lines.bicycle).toMatchObject({ repairing: true, progress: 0, repairsCompleted: 10 });
    expect(after(started, 20.75).lines.bicycle!.progress).toBeCloseTo(0.5, 9);
    // It pays when the repair ends, then waits.
    expect(after(started, 21.7).lines.bicycle).toMatchObject({ repairing: false, progress: 0, repairsCompleted: 11 });
    // Idle at the start: the first repair starts after the idle time.
    expect(after(createInitialState(1), 0.4).lines.bicycle!.repairing).toBe(false);
    expect(after(createInitialState(1), 2).coins).toBe(2);
    // Splitting a jump during a repair changes nothing.
    const split = after(after(started, 4.75), 15.25);
    expect(split.coins).toBe(20);
    // Other manual lines finish once, as in the game.
    const scooter = withLineFields(started, "scooter", { level: 1, repairing: true });
    expect(after(scooter, 20).lines.scooter).toMatchObject({ repairing: false, repairsCompleted: 1 });
  });

  it("speeds up a restarted manual line with taps; the tap that starts a repair adds no progress", () => {
    // 2 taps/s of 5%: 1/1.5 + 0.1 per second, then 0.5 s until the tap that starts the next repair.
    const s = withLineFields(createInitialState(1), "bicycle", { repairing: true });
    const { state, tapEarned } = tickWithPlay(s, 1000, taps("bicycle", 2000, { bicycle: 0.5 }));
    const speed = 1 / 1.5 + 0.1;
    expect(state.lines.bicycle!.repairsCompleted).toBe(Math.floor(1000 / (1 / speed + 0.5)));
    expect(tapEarned / state.coins).toBeCloseTo(0.1 / speed, 3);
  });
});
