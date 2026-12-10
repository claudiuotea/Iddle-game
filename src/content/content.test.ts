/**
 * Checks the live content: the agreed design (docs/milestones/M3.md §5.2 "Fixed") and its structure.
 * It doesn't check tuned numbers; pacing is checked by the simulator.
 */
import { describe, expect, it } from "vitest";
import { roundPrice } from "../core/price";
import { CONTENT } from "./index";
import { GARAGE } from "./garage";

const ascending = (values: number[]) => values.every((v, i) => i === 0 || v > values[i - 1]!);

describe("Garage content", () => {
  it("has the three lines of GDD §4 in unlock order, the first one free", () => {
    expect(CONTENT.eras[0]).toBe(GARAGE);
    expect(GARAGE).toMatchObject({ id: "garage", name: "Garage" });
    expect(GARAGE.lines.map((l) => [l.id, l.name])).toEqual([
      ["bicycle", "Bicycle"],
      ["scooter", "Scooter"],
      ["motorbike", "Motorbike"],
    ]);
    expect(GARAGE.lines[0]!.unlockCost).toBe(0);
  });

  it("has later lines that cost and pay more, with valid numbers", () => {
    for (const key of ["unlockCost", "repairSeconds", "basePay", "levelCostBase", "mechanicCost"] as const) {
      expect(ascending(GARAGE.lines.map((l) => l[key]))).toBe(true);
    }
    for (const l of GARAGE.lines) {
      expect(l.levelCostGrowth).toBeGreaterThan(1);
      for (const n of [l.repairSeconds, l.basePay, l.levelCostBase, l.mechanicCost]) expect(n).toBeGreaterThan(0);
    }
  });

  it("has the agreed shop items, each with its agreed effect", () => {
    expect(GARAGE.shop.map((i) => [i.id, i.effect.stat, i.effect.target])).toEqual([
      ["proWrench", "pay", "bicycle"],
      ["tapGloves", "tapPower", "all"],
      ["chainOil", "speed", "bicycle"],
      ["fastPump", "speed", "scooter"],
      ["scooterDecals", "pay", "scooter"],
      ["garageLights", "pay", "all"],
      ["motoToolkit", "pay", "motorbike"],
      ["impactDriver", "speed", "motorbike"],
      ["airCompressor", "speed", "all"],
      ["neonSign", "pay", "all"],
    ]);
  });

  it("has 8 to 12 shop items with unique ids and ascending costs", () => {
    const shop = GARAGE.shop;
    expect(shop.length).toBeGreaterThanOrEqual(8);
    expect(shop.length).toBeLessThanOrEqual(12);
    expect(new Set(shop.map((i) => i.id)).size).toBe(shop.length);
    expect(ascending(shop.map((i) => i.cost))).toBe(true);
  });

  it("only targets lines of its own era, with multipliers ×2 or ×3 that match the description", () => {
    const names = new Map(GARAGE.lines.map((l) => [l.id, l.name]));
    for (const { description, effect } of GARAGE.shop) {
      expect([2, 3]).toContain(effect.multiplier);
      const subject = effect.target === "all" ? "All lines" : names.get(effect.target);
      expect(subject).toBeDefined();
      const what = effect.stat === "tapPower" ? "Tap power" : `${subject} ${effect.stat}`;
      expect(description).toBe(`${what} ×${effect.multiplier}`);
    }
  });

  it("has an era goal that costs more than everything in the shop", () => {
    expect(GARAGE.goal.name).toBe("Move to the Workshop");
    for (const item of GARAGE.shop) expect(GARAGE.goal.cost).toBeGreaterThan(item.cost);
  });
});

describe("rules in content", () => {
  it("has fixed prices that are already rounded, so the files show what players pay", () => {
    const prices = [
      GARAGE.goal.cost,
      ...GARAGE.lines.flatMap((l) => [l.unlockCost, l.levelCostBase, l.mechanicCost]),
      ...GARAGE.shop.map((i) => i.cost),
      ...CONTENT.deposit.capLevels.map((l) => l.cost),
    ];
    for (const p of prices) expect(roundPrice(p)).toBe(p);
  });

  it("has the line and tap rules of GDD §4.1 and §10", () => {
    expect(CONTENT.lines).toEqual({ mechanicLevel: 5, speedMilestones: [10, 25, 50, 100, 200], milestoneSpeedMultiplier: 2 });
    expect(CONTENT.taps).toMatchObject({ maxPerSecond: 10, windowSeconds: 1 });
    expect(CONTENT.taps.progressPerTap).toBeGreaterThanOrEqual(0.02);
    expect(CONTENT.taps.progressPerTap).toBeLessThanOrEqual(0.1);
  });

  it("has 6 deposit cap levels, 2 h to 8 h, level 0 free, ascending costs (M2 §3.3)", () => {
    const levels = CONTENT.deposit.capLevels;
    expect(levels.map((l) => l.hours)).toEqual([2, 3, 4, 5, 6, 8]);
    expect(levels[0]!.cost).toBe(0);
    expect(ascending(levels.map((l) => l.cost))).toBe(true);
  });

  it("has the offline thresholds of M2 §3.3 and §7", () => {
    expect(CONTENT.offline).toEqual({ minAwaySeconds: 60, returnScreenSeconds: 1800, maxAwaySeconds: 2_592_000, maxClockDebtSeconds: 86_400 });
  });
});
