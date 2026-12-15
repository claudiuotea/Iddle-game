import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { startState, typicalStart } from "./eraStart";
import { addShields, clampShields, shieldsMax, shieldsRoom } from "./shields";
import { createInitialState, type GameState } from "./state";
import { deepFreeze } from "./testing";

const inEra = (era: string, shields = 0): GameState => {
  const s = startState(1, typicalStart(era, CONTENT), CONTENT);
  return { ...s, defense: { ...s.defense, shields } };
};

describe("addShields (M7 §3.7)", () => {
  it("adds shields from the era of defending, up to the max, with one event", () => {
    const s = deepFreeze(inEra("launchPad", 1));
    const r = addShields(s, 1, "daily");
    expect(r.gained).toBe(1);
    expect(r.state.defense.shields).toBe(2);
    expect(r.events).toEqual([{ type: "shieldsGained", amount: 1, source: "daily" }]);
  });

  it("stops at the max and emits nothing when nothing fits", () => {
    const max = shieldsMax(inEra("launchPad"));
    const r = addShields(inEra("launchPad", max - 1), 5, "bonus");
    expect(r.gained).toBe(1);
    expect(r.state.defense.shields).toBe(max);
    const full = inEra("launchPad", max);
    const none = addShields(full, 1, "safe");
    expect(none).toEqual({ state: full, gained: 0, events: [] });
  });

  it("gives nothing before the era of defending", () => {
    for (const era of ["garage", "workshop", "factory"]) {
      const s = inEra(era);
      expect(shieldsRoom(s)).toBe(0);
      expect(addShields(s, 2, "daily")).toEqual({ state: s, gained: 0, events: [] });
    }
  });

  it("ignores zero, negative and broken amounts", () => {
    const s = inEra("launchPad", 0);
    for (const n of [0, -1, 0.5, Number.NaN]) expect(addShields(s, n, "daily").gained).toBe(0);
  });

  it("is what the first era of defending gives (startEra), as before", () => {
    const s = inEra("launchPad");
    expect(startState(1, typicalStart("launchPad", CONTENT), CONTENT).defense.shields).toBe(CONTENT.shields.atUnlock);
    expect(shieldsMax(s)).toBe(CONTENT.shields.max);
    expect(shieldsMax(createInitialState(1))).toBe(CONTENT.shields.max);
  });
});

describe("clampShields", () => {
  it("is a whole number in [0, max]", () => {
    expect(clampShields(2.9, 3)).toBe(2);
    expect(clampShields(-4, 3)).toBe(0);
    expect(clampShields(99, 3)).toBe(3);
    expect(clampShields(1e308, 4)).toBe(4);
  });
});
