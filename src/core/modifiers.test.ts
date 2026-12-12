import { describe, expect, it, vi } from "vitest";
import { activeModifiers, milestoneMultiplier, nextMilestone, payMultiplier, speedMultiplier, tapPower } from "./modifiers";
import { createInitialState, type GameState } from "./state";
import { withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

/** The live milestones (the fixture has only speed bonuses). */
const { CONTENT: LIVE } = await vi.importActual<typeof import("../content")>("../content");

const own = (s: GameState, ...ids: string[]): GameState => ({ ...s, shopOwned: [...s.shopOwned, ...ids] });

describe("modifiers", () => {
  it("are all ×1 in a new game", () => {
    const s = createInitialState(1);
    expect(activeModifiers(s)).toEqual([]);
    expect(payMultiplier(s, "bicycle")).toBe(1);
    expect(speedMultiplier(s, "bicycle")).toBe(1);
    expect(tapPower(s)).toBe(1);
  });

  it("double the speed at each milestone reached", () => {
    const speed = (level: number) => milestoneMultiplier(level, "speed");
    expect([9, 10, 24, 200, 5000].map(speed)).toEqual([1, 2, 2, 2 ** 5, 2 ** 5]);
    expect(nextMilestone(10)?.level).toBe(25);
    expect(nextMilestone(200)).toBeNull();
    const s = createInitialState(1);
    expect(speedMultiplier(withLineFields(s, "bicycle", { level: 9 }), "bicycle")).toBe(1);
    expect(speedMultiplier(withLineFields(s, "bicycle", { level: 10 }), "bicycle")).toBe(2);
    expect(speedMultiplier(withLineFields(s, "bicycle", { level: 50 }), "bicycle")).toBe(8);
    expect(speedMultiplier(withLineFields(s, "bicycle", { level: 200 }), "bicycle")).toBe(32);
  });

  it("apply shop items only to their target line", () => {
    const s = own(createInitialState(1), "proWrench", "fastPump");
    expect(payMultiplier(s, "bicycle")).toBe(2);
    expect(payMultiplier(s, "scooter")).toBe(1);
    expect(speedMultiplier(s, "scooter")).toBe(2);
    expect(speedMultiplier(s, "bicycle")).toBe(1);
  });

  it("stack shop items and milestones multiplicatively", () => {
    let s = own(createInitialState(1), "proWrench", "garageLights", "neonSign", "chainOil", "airCompressor");
    s = withLineFields(s, "bicycle", { level: 25 });
    expect(payMultiplier(s, "bicycle")).toBe(2 * 3 * 2);
    expect(payMultiplier(s, "motorbike")).toBe(3 * 2);
    expect(speedMultiplier(s, "bicycle")).toBe(4 * 2 * 2);
  });

  it("pay milestones multiply the line's pay, speed milestones its speed (M4a AC 9)", () => {
    const at = (level: number) => withLineFields(createInitialState(1), "bicycle", { level });
    const both = (level: number) => [payMultiplier(at(level), "bicycle", LIVE), speedMultiplier(at(level), "bicycle", LIVE)];
    expect([74, 75, 99, 100, 124, 125, 200, 500, 9999].map(both)).toEqual([
      [1, 8], [2, 8], [2, 8], [2, 16], [2, 16], [4, 16], [2 ** 4, 32], [2 ** 10, 32], [2 ** 10, 32],
    ]);
    // Only that line.
    expect(payMultiplier(at(500), "scooter", LIVE)).toBe(1);
  });

  it("6 Blueprints raise every line's pay by 30%, not speed or tap power (M4a AC 7)", () => {
    const s = { ...own(createInitialState(1), "proWrench"), blueprints: 6 };
    expect(payMultiplier(s, "bicycle")).toBeCloseTo(2 * 1.3, 12);
    expect(payMultiplier(s, "motorbike")).toBeCloseTo(1.3, 12);
    expect(speedMultiplier(s, "bicycle")).toBe(1);
    expect(tapPower(s)).toBe(1);
  });

  it("tap power multiplies with Tap Gloves", () => {
    expect(tapPower(own(createInitialState(1), "tapGloves"))).toBe(2);
  });

  it("ignore owned ids that are not in the shop", () => {
    expect(activeModifiers(own(createInitialState(1), "nope"))).toEqual([]);
  });
});
