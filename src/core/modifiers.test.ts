import { describe, expect, it, vi } from "vitest";
import { activeModifiers, milestonesReached, payMultiplier, speedMultiplier, tapPower } from "./modifiers";
import { createInitialState, type GameState } from "./state";
import { withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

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
    expect(milestonesReached(9)).toBe(0);
    expect(milestonesReached(10)).toBe(1);
    expect(milestonesReached(24)).toBe(1);
    expect(milestonesReached(200)).toBe(5);
    expect(milestonesReached(5000)).toBe(5);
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

  it("tap power multiplies with Tap Gloves", () => {
    expect(tapPower(own(createInitialState(1), "tapGloves"))).toBe(2);
  });

  it("ignore owned ids that are not in the shop", () => {
    expect(activeModifiers(own(createInitialState(1), "nope"))).toEqual([]);
  });
});
