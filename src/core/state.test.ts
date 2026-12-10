import { describe, expect, it } from "vitest";
import { SAVE_VERSION, createInitialState, tick } from "./state";

describe("game state", () => {
  it("starts empty with the current save version", () => {
    const s = createInitialState(42);
    expect(s).toEqual({ saveVersion: SAVE_VERSION, rngState: 42, coins: 0, elapsedSeconds: 0 });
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
});
