import { describe, expect, it } from "vitest";
import { CONTENT, type Content } from "../content";
import { depositCapSeconds } from "./deposit";
import { addEnergy, refillEnergy, secondsUntilEnergy } from "./energy";
import { startState, typicalStart } from "./eraStart";
import { normalState } from "./modifiers";
import { NO_PERKS, energyRefill, perks } from "./perks";
import { lineStats, playIncomePerSecond } from "./production";
import { addShields, shieldsMax } from "./shields";
import { currentEra, type GameState } from "./state";

const { milestones, perkCaps } = CONTENT.daily.streak;
const ENERGY = CONTENT.raids.energy;

const withPerks = (s: GameState, days: number[]): GameState => ({
  ...s,
  daily: { ...s.daily, streak: { ...s.daily.streak, best: Math.max(0, ...days), perks: days } },
});
const inEra = (era: string, days: number[] = []): GameState => withPerks(startState(1, typicalStart(era, CONTENT), CONTENT), days);
const ALL = milestones.filter((m) => m.perk !== null).map((m) => m.day);

describe("perks (M7 §3.3, AC 6)", () => {
  it("are none without a perk", () => {
    expect(perks(inEra("garage"))).toEqual(NO_PERKS);
  });

  it("add up by kind; all of them reach exactly the caps", () => {
    expect(perks(inEra("garage", [7, 14]))).toEqual({ ...NO_PERKS, energyCap: 1, depositSeconds: 1800 });
    expect(perks(inEra("garage", [30, 200, 365]))).toMatchObject({ incomeShare: 0.1 });
    const all = perks(inEra("garage", ALL));
    for (const kind of Object.keys(perkCaps) as (keyof typeof perkCaps)[]) expect(all[kind], kind).toBeCloseTo(perkCaps[kind], 9);
  });

  it("never exceed the caps, whatever the ladder or the save says (the cap test)", () => {
    const greedy: Content = structuredClone(CONTENT);
    greedy.daily.streak.milestones = milestones.map((m) => ({ ...m, perk: { incomeShare: 1, depositSeconds: 1e6, energyCap: 5, refillShare: 0.9, shieldSlots: 3 } }));
    expect(perks(inEra("garage", ALL), greedy)).toEqual(perkCaps);
    // A repeated or unknown day counts once, or not at all.
    expect(perks(inEra("garage", [30, 30, 30, 8]))).toEqual({ ...NO_PERKS, incomeShare: 0.03 });
  });

  it("raise all income for good, also the normal income rewards are measured with", () => {
    const s = inEra("factory");
    const line = currentEra(s).lines[0]!.id;
    const perked = withPerks(s, [30]);
    expect(lineStats(perked, line).payPerRepair).toBeCloseTo(lineStats(s, line).payPerRepair * 1.03, 6);
    expect(playIncomePerSecond(normalState(perked))).toBeCloseTo(playIncomePerSecond(normalState(s)) * 1.03, 6);
    const all = withPerks(s, ALL);
    // The shares add up (+10% in all), like Blueprints.
    expect(playIncomePerSecond(all)).toBeCloseTo(playIncomePerSecond(s) * 1.1, 6);
  });

  it("make the deposit hold 30 minutes more per perk at every cap level", () => {
    for (let capLevel = 0; capLevel < CONTENT.deposit.capLevels.length; capLevel++) {
      const s = { ...inEra("garage"), deposit: { amount: 0, filledSeconds: 0, capLevel } };
      expect(depositCapSeconds(withPerks(s, [14]))).toBe(depositCapSeconds(s) + 1800);
      expect(depositCapSeconds(withPerks(s, [14, 150]))).toBe(depositCapSeconds(s) + 3600);
    }
  });

  it("let energy refill to one more, 10% faster", () => {
    const s = { ...inEra("workshop", [7, 60]), energy: { amount: 0, refillSeconds: 0 } };
    expect(energyRefill(s)).toEqual({ max: ENERGY.max + 1, refillSeconds: ENERGY.refillSeconds * 0.9 });
    expect(refillEnergy(s, 1e9, CONTENT)).toEqual({ amount: ENERGY.max + 1, refillSeconds: 0 });
    expect(secondsUntilEnergy(s, ENERGY.max + 1, CONTENT)).toBeCloseTo((ENERGY.max + 1) * ENERGY.refillSeconds * 0.9, 6);
    const plain = { ...inEra("workshop"), energy: { amount: 0, refillSeconds: 0 } };
    expect(refillEnergy(plain, 1e9, CONTENT).amount).toBe(ENERGY.max);
    expect(secondsUntilEnergy(plain, ENERGY.max + 1, CONTENT)).toBeNull();
    // A reward that reaches the higher maximum stops the refill there, not before.
    const nine = { ...s, energy: { amount: ENERGY.max - 1, refillSeconds: 100 } };
    expect(addEnergy(nine, 1, CONTENT)).toEqual({ amount: ENERGY.max, refillSeconds: 100 });
    expect(addEnergy(nine, 2, CONTENT)).toEqual({ amount: ENERGY.max + 1, refillSeconds: 0 });
  });

  it("give a 4th shield slot, used from the Launch Pad on", () => {
    const pad = { ...inEra("launchPad", [100]), defense: { ...inEra("launchPad").defense, shields: CONTENT.shields.max } };
    expect(shieldsMax(pad)).toBe(CONTENT.shields.max + 1);
    expect(addShields(pad, 2, "daily").state.defense.shields).toBe(CONTENT.shields.max + 1);
    const factory = inEra("factory", [100]);
    expect(shieldsMax(factory)).toBe(CONTENT.shields.max + 1);
    expect(addShields(factory, 1, "daily").gained).toBe(0);
  });
});
