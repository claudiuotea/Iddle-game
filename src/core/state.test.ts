import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { tick } from "./production";
import { PRESTIGE_RULES, SAVE_VERSION, createInitialState, currentEra, findLineDef, rebaseGameTime, shiftGameTime } from "./state";

vi.mock("../content", () => import("../content/fixture"));

/** Dotted paths of a state, descending into objects until a path classified in PRESTIGE_RULES. */
function statePaths(value: unknown, prefix = ""): string[] {
  if (prefix !== "" && prefix in PRESTIGE_RULES) return [prefix];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => statePaths(v, prefix === "" ? k : `${prefix}.${k}`));
}

describe("game state", () => {
  it("starts a new game: 0 coins, Bicycle level 1 manual and idle, Scooter and Motorbike locked", () => {
    const s = createInitialState(42);
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(3);
    expect(s.rngState).toBe(42);
    expect(s.coins).toBe(0);
    expect(s.elapsedSeconds).toBe(0);
    expect(s.eraIndex).toBe(0);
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
    const extended = { ...s, energy: 5, deposit: { ...s.deposit, shields: 2 } };
    expect(statePaths(extended).filter((p) => !(p in PRESTIGE_RULES)).sort()).toEqual(["deposit.shields", "energy"]);
  });

  it("shiftGameTime moves exactly the game-time stamps (elapsedSeconds, recentTapTimes)", () => {
    // The list of game-time stamp fields. A milestone adding one (energy, boosts, raid timers) adds it here
    // and to mapGameTime (used by shiftGameTime and rebaseGameTime).
    const GAME_TIME_STAMPS = ["elapsedSeconds", "recentTapTimes"];
    const base = createInitialState(1);
    const s = {
      ...base,
      elapsedSeconds: 100,
      recentTapTimes: [99.5, 100],
      coins: 7,
      deposit: { amount: 3, filledSeconds: 30, capLevel: 1 },
      wallClock: { lastSeenMs: 5000, firstSeenMs: 1000 },
    };
    const shifted = shiftGameTime(s, -40);
    expect(shifted.elapsedSeconds).toBe(60);
    expect(shifted.recentTapTimes).toEqual([59.5, 60]);
    const changed = (Object.keys(s) as (keyof typeof s)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(shifted[k]));
    expect(changed.sort()).toEqual(GAME_TIME_STAMPS);
    expect(s.elapsedSeconds).toBe(100);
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
