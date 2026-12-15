import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { tick } from "./production";
import { PRESTIGE_RULES, SAVE_VERSION, byPrestigeRules, createInitialState, currentEra, eraRun, findLineDef, freshLines, nextRun, rebaseGameTime, startEra } from "./state";
import { deepFreeze } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

/** Dotted paths of a state, descending into objects until a path classified in PRESTIGE_RULES. */
function statePaths(value: unknown, prefix = ""): string[] {
  if (prefix !== "" && prefix in PRESTIGE_RULES) return [prefix];
  if (typeof value !== "object" || value === null || Array.isArray(value) || Object.keys(value).length === 0) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => statePaths(v, prefix === "" ? k : `${prefix}.${k}`));
}

describe("game state", () => {
  it("starts a new game: 0 coins, Bicycle level 1 manual and idle, Scooter and Motorbike locked", () => {
    const s = createInitialState(42);
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(11);
    expect(s.rngState).toBe(42);
    expect(s.coins).toBe(0);
    expect(s.elapsedSeconds).toBe(0);
    expect(s.eraIndex).toBe(0);
    expect(s.blueprints).toBe(0);
    expect(s.lastEraRuns).toBe(0);
    expect(s.shopOwned).toEqual([]);
    expect(s.recentTapTimes).toEqual([]);
    expect(s.stats).toEqual({ coinsEarnedThisRun: 0, totalTaps: 0 });
    expect(s.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
    expect(s.wallClock).toEqual({ lastSeenMs: null, firstSeenMs: null });
    expect(s.lines).toEqual({
      bicycle: { level: 1, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 },
      scooter: { level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 },
      motorbike: { level: 0, hasMechanic: false, repairing: false, progress: 0, repairsCompleted: 0 },
    });
    expect(findLineDef(s, "scooter")!.unlockCost).toBe(100);
    expect(findLineDef(s, "motorbike")!.unlockCost).toBe(1500);
  });

  it("stores the seed as an unsigned 32-bit integer", () => {
    expect(createInitialState(-1).rngState).toBe(4294967295);
  });

  it("is plain JSON (can be saved and loaded unchanged)", () => {
    const s = tick(createInitialState(42), 12.5);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it("advances time without changing the input state", () => {
    const s0 = createInitialState(1);
    const s1 = tick(s0, 2.5);
    expect(s1.elapsedSeconds).toBe(2.5);
    expect(s0.elapsedSeconds).toBe(0);
  });

  it("rejects negative or invalid time steps", () => {
    const s = createInitialState(1);
    expect(() => tick(s, -1)).toThrow(RangeError);
    expect(() => tick(s, Number.NaN)).toThrow(RangeError);
    expect(() => tick(s, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it("finds the current era and rejects unknown eras", () => {
    expect(currentEra({ eraIndex: 0 }).id).toBe("garage");
    expect(() => currentEra({ eraIndex: 5 }, CONTENT)).toThrow(RangeError);
  });

  it("classifies every state field as kept or reset on prestige (M2 §3.4, AC 16)", () => {
    expect(statePaths(createInitialState(1)).sort()).toEqual(Object.keys(PRESTIGE_RULES).sort());
    expect(PRESTIGE_RULES["deposit.capLevel"]).toBe("kept");
    expect(PRESTIGE_RULES["wallClock.lastSeenMs"]).toBe("kept");
    expect(PRESTIGE_RULES["wallClock.firstSeenMs"]).toBe("kept");
    for (const reset of ["deposit.amount", "deposit.filledSeconds", "coins", "lines"]) expect(PRESTIGE_RULES[reset]).toBe("reset");
  });

  it("a new unclassified field fails the prestige classification check", () => {
    const s = createInitialState(1);
    const extended = { ...s, gems: 5, purchases: {}, raidLog: [], deposit: { ...s.deposit, shields: 2 } };
    expect(statePaths(extended).filter((p) => !(p in PRESTIGE_RULES)).sort()).toEqual(["deposit.shields", "gems", "purchases", "raidLog"]);
  });

  it("rebaseGameTime moves exactly the game-time stamps (elapsedSeconds, recentTapTimes)", () => {
    // The list of game-time stamp fields. A milestone adding one (energy, boosts, raid timers) adds it here
    // and to rebaseGameTime.
    const GAME_TIME_STAMPS = ["daily", "defense", "elapsedSeconds", "recentTapTimes", "review"];
    const base = createInitialState(1);
    const entry = { id: 1, raiderId: "rex", atSeconds: 70, outcome: "stolen" as const, stolen: 5, damagedLineId: null, revenged: false, seen: false };
    const s = {
      ...base,
      elapsedSeconds: 100,
      recentTapTimes: [99.5, 100],
      defense: { ...base.defense, shields: 2, countedSeconds: 50, log: [entry], nextLogId: 2 },
      coins: 7,
      deposit: { amount: 3, filledSeconds: 30, capLevel: 1 },
      wallClock: { lastSeenMs: 5000, firstSeenMs: 1000 },
      daily: { ...base.daily, day: 20_000, daysPlayed: 3, lastStreakSeconds: 80, lastGiftSeconds: 90, visitSeconds: 10 },
      review: { ...base.review, asks: 1, lastAskDay: 19_990, lastLossSeconds: 95 },
    };
    const shifted = rebaseGameTime(s, 60);
    expect(shifted.elapsedSeconds).toBe(60);
    expect(shifted.recentTapTimes).toEqual([59.5, 60]);
    // Only the log's stamps move; the counter is a duration.
    expect(shifted.defense).toEqual({ ...s.defense, log: [{ ...entry, atSeconds: 30 }] });
    // The daily stamps move; the day, the visit's play and the counters don't (M7 §3.5).
    expect(shifted.daily).toEqual({ ...s.daily, lastStreakSeconds: 40, lastGiftSeconds: 50 });
    expect(shifted.review).toEqual({ ...s.review, lastLossSeconds: 55 });
    const changed = (Object.keys(s) as (keyof typeof s)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(shifted[k]));
    expect(changed.sort()).toEqual(GAME_TIME_STAMPS);
    expect(s.elapsedSeconds).toBe(100);
  });

  it("startEra keeps and resets every field as PRESTIGE_RULES says (M4a AC 2)", () => {
    /** The state with every leaf changed to something that is neither its start value nor a value startEra sets. */
    const changed = (value: unknown): unknown => {
      if (typeof value === "number") return value + 17;
      if (typeof value === "boolean") return !value;
      if (value === null) return 17;
      if (Array.isArray(value)) return [17];
      return Object.fromEntries(Object.entries(value as object).map(([k, v]) => [k, changed(v)]));
    };
    const at = (value: unknown, path: string) => path.split(".").reduce((v, key) => (v as Record<string, unknown>)[key], value);
    const start = createInitialState(1);
    const before = changed(start) as typeof start;
    const next = { eraIndex: 1, lastEraRuns: 3, blueprints: 8, coins: 55 };
    const after = startEra(deepFreeze(before), next);
    for (const [path, rule] of Object.entries(PRESTIGE_RULES)) {
      if (path in next) continue;
      expect(at(before, path), path).not.toEqual(at(start, path));
      const expected = path === "lines" ? freshLines(1) : rule === "kept" ? at(before, path) : at(start, path);
      expect(at(after, path), path).toEqual(expected);
    }
    expect(after).toMatchObject(next);
    expect(Object.keys(after.lines)).toEqual(["cart", "van"]);
    expect(after.lines.cart!.level).toBe(1);
    expect(after.lines.van!.level).toBe(0);
    expect(Object.keys(after).sort()).toEqual(Object.keys(start).sort());
  });

  it("startEra gives the first shields once, when the era of defending is reached (M6b §3.5)", () => {
    const start = (from: number, to: number, shields = 0, lastEraRuns = 0) =>
      startEra({ ...createInitialState(1), eraIndex: from, defense: { ...createInitialState(1).defense, shields, damagedLineId: "cart" } }, { eraIndex: to, lastEraRuns, blueprints: 0, coins: 0 });
    expect(CONTENT.defense.era).toBe("moon");
    expect(start(0, 1).defense.shields).toBe(0);
    expect(start(1, 2).defense).toEqual({ ...createInitialState(1).defense, shields: 2 });
    expect(start(0, 2).defense.shields).toBe(2);
    expect(start(1, 2, 2).defense.shields).toBe(3);
    // Inside the last era nothing more comes.
    expect(start(2, 2, 1, 1).defense.shields).toBe(1);
  });

  it("startEra refuses a state with a field nobody classified", () => {
    const extended = { ...createInitialState(1) };
    const rule = PRESTIGE_RULES.coins!;
    delete PRESTIGE_RULES.coins;
    try {
      expect(() => startEra(extended, { eraIndex: 1, lastEraRuns: 0, blueprints: 5, coins: 0 })).toThrow(/coins/);
    } finally {
      PRESTIGE_RULES.coins = rule;
    }
  });

  it("an era change refuses an unclassified field that starts empty, instead of wiping it", () => {
    const s = createInitialState(1);
    expect(() => byPrestigeRules("", { ...s, purchases: { noAds: true } }, { ...s, purchases: {} })).toThrow(/purchases/);
    expect(() => byPrestigeRules("", { ...s, raidLog: [1] }, { ...s, raidLog: [] })).toThrow(/raidLog/);
    expect(() => byPrestigeRules("", { ...s, raidLog: [1] }, { ...s, raidLog: [0] })).toThrow(/raidLog/);
  });

  it("nextRun goes through the eras once, then repeats the last one", () => {
    let run = { eraIndex: 0, lastEraRuns: 0 };
    const seen = [run];
    for (let i = 0; i < 4; i++) seen.push((run = nextRun(run)));
    expect(seen.map((r) => [r.eraIndex, r.lastEraRuns, eraRun(r)])).toEqual([[0, 0, 1], [1, 0, 1], [2, 0, 1], [2, 1, 2], [2, 2, 3]]);
  });

  it("rebaseGameTime sets game time exactly and keeps each stamp's distance to it", () => {
    const base = createInitialState(1);
    const s = { ...base, elapsedSeconds: 100, recentTapTimes: [99.5, 100] };
    expect(rebaseGameTime(s, 40)).toMatchObject({ elapsedSeconds: 40, recentTapTimes: [39.5, 40] });
    // Where adding a shift loses everything (1e300 + (10 - 1e300) === 0), the rebase is exact.
    const huge = { ...base, elapsedSeconds: 1e300, recentTapTimes: [1e300] };
    expect(rebaseGameTime(huge, 10)).toMatchObject({ elapsedSeconds: 10, recentTapTimes: [10] });
  });
});
