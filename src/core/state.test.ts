import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { tick } from "./production";
import { SAVE_VERSION, createInitialState, currentEra, findLineDef } from "./state";

describe("game state", () => {
  it("starts a new game: 0 coins, Bicycle level 1 manual and idle, Scooter and Motorbike locked", () => {
    const s = createInitialState(42);
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(SAVE_VERSION).toBe(2);
    expect(s.rngState).toBe(42);
    expect(s.coins).toBe(0);
    expect(s.elapsedSeconds).toBe(0);
    expect(s.eraIndex).toBe(0);
    expect(s.shopOwned).toEqual([]);
    expect(s.recentTapTimes).toEqual([]);
    expect(s.stats).toEqual({ coinsEarnedThisRun: 0, totalTaps: 0 });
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
});
