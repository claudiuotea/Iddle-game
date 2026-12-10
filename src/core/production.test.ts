import { describe, expect, it } from "vitest";
import { tapLine } from "./actions";
import { PROGRESS_EPSILON, advanceProduction, incomePerSecond, lineStats, splitProgress, tick } from "./production";
import { createInitialState, type GameState } from "./state";
import { ok, withLineFields } from "./testing";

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
