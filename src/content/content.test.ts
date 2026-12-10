import { describe, expect, it } from "vitest";
import { CONTENT } from "./index";
import { GARAGE } from "./garage";

describe("Garage content", () => {
  it("has the three lines of GDD §4.2 in unlock order", () => {
    expect(GARAGE.lines.map((l) => l.id)).toEqual(["bicycle", "scooter", "motorbike"]);
    const [bicycle, scooter, motorbike] = GARAGE.lines;
    expect(bicycle).toMatchObject({ unlockCost: 0, repairSeconds: 1.5, basePay: 2, levelCostBase: 5, levelCostGrowth: 1.08, mechanicCost: 50 });
    expect(scooter).toMatchObject({ unlockCost: 100, repairSeconds: 4, basePay: 40, levelCostBase: 100, levelCostGrowth: 1.12, mechanicCost: 800 });
    expect(motorbike).toMatchObject({ unlockCost: 1500, repairSeconds: 10, basePay: 500, levelCostBase: 1500, levelCostGrowth: 1.13, mechanicCost: 10000 });
  });

  it("has 8 to 12 shop items with unique ids and ascending costs", () => {
    const shop = GARAGE.shop;
    expect(shop.length).toBeGreaterThanOrEqual(8);
    expect(shop.length).toBeLessThanOrEqual(12);
    expect(new Set(shop.map((i) => i.id)).size).toBe(shop.length);
    for (let i = 1; i < shop.length; i++) expect(shop[i]!.cost).toBeGreaterThan(shop[i - 1]!.cost);
  });

  it("only targets lines of its own era, with multipliers above 1", () => {
    const lineIds = new Set(GARAGE.lines.map((l) => l.id));
    for (const item of GARAGE.shop) {
      if (item.effect.target !== "all") expect(lineIds.has(item.effect.target)).toBe(true);
      expect(item.effect.multiplier).toBeGreaterThan(1);
    }
  });

  it("has the line and tap rules of GDD §4.1 and §10", () => {
    expect(CONTENT.eras[0]).toBe(GARAGE);
    expect(CONTENT.lines).toEqual({ mechanicLevel: 5, speedMilestones: [10, 25, 50, 100, 200], milestoneSpeedMultiplier: 2 });
    expect(CONTENT.taps).toEqual({ maxPerSecond: 10, windowSeconds: 1, progressPerTap: 0.05 });
  });

  it("has 6 deposit cap levels, 2 h to 8 h, level 0 free, ascending costs (M2 §3.3)", () => {
    const levels = CONTENT.deposit.capLevels;
    expect(levels.map((l) => l.hours)).toEqual([2, 3, 4, 5, 6, 8]);
    expect(levels[0]!.cost).toBe(0);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]!.hours).toBeGreaterThan(levels[i - 1]!.hours);
      expect(levels[i]!.cost).toBeGreaterThan(levels[i - 1]!.cost);
    }
  });

  it("has the offline thresholds of M2 §3.3 and §7", () => {
    expect(CONTENT.offline).toEqual({ minAwaySeconds: 60, returnScreenSeconds: 1800, maxAwaySeconds: 2_592_000, maxClockDebtSeconds: 86_400 });
  });
});
