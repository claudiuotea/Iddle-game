import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { refillEnergy, secondsUntilEnergy } from "./energy";
import { startState, typicalStart } from "./eraStart";
import { createInitialState, type GameState } from "./state";

const REFILL = CONTENT.raids.energy.refillSeconds;
const workshop = (amount: number, refillSeconds = 0): GameState => ({ ...startState(1, typicalStart("workshop", CONTENT), CONTENT), energy: { amount, refillSeconds } });

describe("secondsUntilEnergy", () => {
  it("is 0 with enough energy, and otherwise the refill time to the amount", () => {
    expect(secondsUntilEnergy(workshop(6), 6, CONTENT)).toBe(0);
    expect(secondsUntilEnergy(workshop(14), 9, CONTENT)).toBe(0);
    expect(secondsUntilEnergy(workshop(7, 200), 9, CONTENT)).toBe(2 * REFILL - 200);
    expect(secondsUntilEnergy(workshop(0), 10, CONTENT)).toBe(10 * REFILL);
  });

  it("agrees with the refill: at that time the amount is there, a second before it isn't", () => {
    for (const [amount, progress, want] of [[0, 0, 3], [2, 1199, 3], [4, 600, 9], [9, 10, 10]] as const) {
      const s = workshop(amount, progress);
      const seconds = secondsUntilEnergy(s, want, CONTENT)!;
      expect(refillEnergy(s, seconds, CONTENT).amount).toBe(want);
      expect(refillEnergy(s, seconds - 1, CONTENT).amount).toBeLessThan(want);
    }
  });

  it("is null above the refill's maximum and before the era of raids", () => {
    expect(secondsUntilEnergy(workshop(3), 11, CONTENT)).toBeNull();
    expect(secondsUntilEnergy({ ...createInitialState(1), energy: { amount: 0, refillSeconds: 0 } }, 3, CONTENT)).toBeNull();
  });
});
