/**
 * Checks the live content: the agreed design (docs/milestones/M3.md §5.2 "Fixed") and its structure.
 * It doesn't check tuned numbers; pacing is checked by the simulator.
 */
import { describe, expect, it } from "vitest";
import { roundPrice } from "../core/price";
import { CONTENT, type RaidLevelDef, type Reward, type SafeDef } from "./index";
import { CONTENT as FIXTURE } from "./fixture";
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

describe("all six eras (M4a §4.1)", () => {
  const { eras } = CONTENT;

  it("are the eras, lines and goals of GDD §4, in order", () => {
    expect(eras.map((e) => [e.id, e.name, ...e.lines.map((l) => l.name), e.goal.name])).toEqual([
      ["garage", "Garage", "Bicycle", "Scooter", "Motorbike", "Move to the Workshop"],
      ["workshop", "Workshop", "Hatchback", "Pickup truck", "Sports car", "Open the Factory"],
      ["factory", "Factory", "Bus", "Truck", "Excavator", "Build the Launch Pad"],
      ["launchPad", "Launch Pad", "Prop plane", "Jet", "Test rocket", "Reach Orbit"],
      ["orbit", "Orbit", "Satellite", "Space capsule", "Station module", "Go Galactic"],
      ["galaxy", "Galaxy", "Shuttle", "Starship", "Warp cruiser", "Jump to Galaxy"],
    ]);
    for (const e of eras) {
      expect(e.phrase.the).toMatch(new RegExp(`${e.name}$`));
      expect(e.phrase.in).toMatch(new RegExp(`^(in|at) .*${e.name}$`));
    }
  });

  it("have era, line and Shop ids that are unique over all eras", () => {
    const ids = eras.flatMap((e) => [e.id, ...e.lines.map((l) => l.id), ...e.shop.map((i) => i.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(eras.map((e) => [e.name, e] as const))("%s: later lines cost and pay more, the Shop is in price order, with valid numbers", (_name, era) => {
    expect(era.lines[0]!.unlockCost).toBe(0);
    for (const key of ["unlockCost", "repairSeconds", "basePay", "levelCostBase", "mechanicCost"] as const) {
      expect(ascending(era.lines.map((l) => l[key])), key).toBe(true);
    }
    for (const l of era.lines) {
      expect(l.levelCostGrowth).toBeGreaterThan(1);
      for (const n of [l.repairSeconds, l.basePay, l.levelCostBase, l.mechanicCost]) expect(n).toBeGreaterThan(0);
    }
    expect(era.shop.length).toBeGreaterThanOrEqual(8);
    expect(era.shop.length).toBeLessThanOrEqual(12);
    expect(new Set(era.shop.map((i) => i.name)).size).toBe(era.shop.length);
    expect(ascending(era.shop.map((i) => i.cost))).toBe(true);
    for (const item of era.shop) expect(era.goal.cost).toBeGreaterThan(item.cost);
  });

  it.each(eras.map((e) => [e.name, e] as const))("%s: every Shop item changes a line of its own era and says what it does", (_name, era) => {
    const names = new Map(era.lines.map((l) => [l.id, l.name]));
    for (const { description, effect } of era.shop) {
      expect(effect.multiplier).toBeGreaterThanOrEqual(2);
      expect(effect.multiplier).toBeLessThanOrEqual(5);
      const subject = effect.target === "all" ? "All lines" : names.get(effect.target);
      expect(subject).toBeDefined();
      const what = effect.stat === "tapPower" ? "Tap power" : `${subject} ${effect.stat}`;
      expect(description).toBe(`${what} ×${effect.multiplier}`);
    }
  });

  it("start with small steps: the first upgrade costs about 1/3,000 of the goal just bought (M4-numbers §3.1)", () => {
    for (let i = 1; i < eras.length; i++) {
      const steps = eras[i - 1]!.goal.cost / eras[i]!.lines[0]!.levelCostBase;
      expect(steps, eras[i]!.name).toBeGreaterThan(1800);
      expect(steps, eras[i]!.name).toBeLessThan(4000);
    }
  });
});

describe("rules in content", () => {
  it("has fixed prices that are already rounded, so the files show what players pay", () => {
    const prices = [
      ...CONTENT.eras.map((e) => e.goal.cost),
      ...CONTENT.eras.flatMap((e) => e.lines.flatMap((l) => [l.unlockCost, l.levelCostBase, l.mechanicCost])),
      ...CONTENT.eras.flatMap((e) => e.shop.map((i) => i.cost)),
      ...CONTENT.deposit.capLevels.map((l) => l.cost),
    ];
    for (const p of prices) expect(roundPrice(p)).toBe(p);
  });

  it("has the line and tap rules of GDD §4.1 and §10", () => {
    const { mechanicLevel, milestones } = CONTENT.lines;
    expect(mechanicLevel).toBe(5);
    const levels = (stat: string) => milestones.filter((m) => m.stat === stat).map((m) => m.level);
    expect(levels("speed")).toEqual([10, 25, 50, 100, 200]);
    expect(levels("pay")).toEqual([75, 125, 150, 175, 250, 300, 350, 400, 450, 500]); // M4a decision 4
    expect(ascending(milestones.map((m) => m.level))).toBe(true);
    for (const m of milestones) expect(m.multiplier).toBe(2);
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

  it("opens one deposit cap level per era, at 2-10% of that era's goal", () => {
    const levels = CONTENT.deposit.capLevels;
    expect(levels.map((l) => l.era)).toEqual(["garage", "garage", "workshop", "factory", "launchPad", "orbit"]);
    for (const { cost, era } of levels.slice(1)) {
      const share = cost / CONTENT.eras.find((e) => e.id === era)!.goal.cost;
      expect(share).toBeGreaterThan(0.02);
      expect(share).toBeLessThan(0.1);
    }
  });

  it("has the decided era change rules (M4a §12)", () => {
    expect(CONTENT.prestige).toEqual({
      incomePerBlueprint: 0.05,
      blueprintsAtGoal: 5,
      blueprintPower: 0.5,
      maxPerChange: 10,
      carryShare: 0.01,
      repeatGoalGrowth: 0.15,
    });
  });

  it("has the offline thresholds of M2 §3.3 and §7", () => {
    expect(CONTENT.offline).toEqual({ minAwaySeconds: 60, returnScreenSeconds: 1800, maxAwaySeconds: 2_592_000, maxClockDebtSeconds: 86_400 });
  });
});

describe("raids (M6a §3.1)", () => {
  const { raids } = CONTENT;
  /** One energy is worth 5 units (docs/milestones/M5a.md §3.2): an energy safe counts with it. */
  const PER_ENERGY = 5;

  /** Exact value of a plain raid in units for a player who always takes the better of "stop" and "one more" (as in M5a §3.2). */
  function bestPlay(level: RaidLevelDef): number {
    const worth = (s: SafeDef) => (s.kind === "coins" ? s.units : s.kind === "energy" ? s.energy * PER_ENERGY : 0);
    const value = (left: number[], loot: number, picks: number): number => {
      if (picks === 0) return loot;
      const closed = left.reduce((a, b) => a + b, 0);
      const more = level.safes.reduce((sum, { safe }, i) => {
        if (left[i] === 0 || safe.kind === "alarm") return sum;
        return sum + (left[i]! / closed) * value(left.map((n, j) => (j === i ? n - 1 : n)), loot + worth(safe), picks - 1);
      }, 0);
      return picks === raids.picks ? more : Math.max(loot, more);
    };
    return value(level.safes.map((s) => s.count), 0, raids.picks);
  }

  it("has the three levels with unchanged ids, each costing 3 energy", () => {
    expect(raids.levels.map((l) => l.id)).toEqual(["safe", "bold", "reckless"]);
    for (const level of raids.levels) expect(level.energy, level.id).toBe(3);
  });

  it("pays 5 units per energy at every level with good play", () => {
    for (const level of raids.levels) expect(bestPlay(level) / level.energy, level.id).toBeCloseTo(PER_ENERGY, 1);
  });

  it("has the bag sizes 1, 2 and 3, a 1-hour rest, and a loot cap above one plain jackpot", () => {
    expect(raids.stakes).toEqual([1, 2, 3]);
    expect(raids.restSeconds).toBe(3600);
    expect(CONTENT.saveLimits.maxRaidStake).toBe(Math.max(...raids.stakes));
    expect(raids.lootMaxGoalShare).toBe(0.15);
    // A plain raid's single best safe is never cut by the cap.
    const bestSafe = Math.max(...raids.levels.flatMap((l) => l.safes.map(({ safe }) => (safe.kind === "coins" ? safe.units : 0))));
    expect(bestSafe * raids.unitMaxGoalShare).toBeLessThan(raids.lootMaxGoalShare);
  });
});

describe("defending (M6b §3.1)", () => {
  const { defense, shields, raids, saveLimits } = CONTENT;

  it("opens in the Launch Pad with the decided limits (rough until M9)", () => {
    expect(defense.era).toBe("launchPad");
    expect(CONTENT.eras.some((e) => e.id === defense.era)).toBe(true);
    expect(defense.graceSeconds).toBeLessThan(defense.raidEverySeconds);
    // Frequent short visits can't bring more raids than one long absence.
    expect(defense.maxRaidsPerAbsence).toBeLessThanOrEqual(defense.maxRaidsPerWindow);
    for (const [low, high] of [defense.stealShare, defense.absenceTheftCap]) expect(0 < low && low <= high && high < 1).toBe(true);
    expect(defense.damagedPay).toBeGreaterThan(0);
    expect(defense.damagedPay).toBeLessThan(1);
    expect(defense.revengeBonus).toBeGreaterThan(1);
    expect(defense.logSize).toBeLessThanOrEqual(saveLimits.maxRaidLog);
    expect(shields.atUnlock).toBeLessThanOrEqual(shields.max);
  });

  it("keeps at least a window's raids in the log, so the window limit sees all of them (M6 review finding 2)", () => {
    expect(defense.logSize).toBeGreaterThanOrEqual(defense.maxRaidsPerWindow);
  });

  it("gives Bold one shield safe in place of its empty one: still 5 units per energy", () => {
    const bold = raids.levels.find((l) => l.id === "bold")!;
    expect(bold.safes.filter((s) => s.safe.kind === "shield")).toEqual([{ safe: { kind: "shield" }, count: 1 }]);
    expect(bold.safes.some((s) => s.safe.kind === "empty")).toBe(false);
  });

  it("keeps every level's safes within the save limits", () => {
    for (const level of raids.levels) {
      expect(level.safes.reduce((n, s) => n + s.count, 0), level.id).toBeLessThanOrEqual(saveLimits.maxRaidSafes);
      expect(level.safes.reduce((n, s) => n + s.count, 0), level.id).toBeGreaterThanOrEqual(raids.picks);
      for (const { safe } of level.safes) {
        if (safe.kind === "coins") expect(safe.units).toBeLessThanOrEqual(saveLimits.maxSafeUnits);
        if (safe.kind === "energy") expect(safe.energy * Math.max(...raids.stakes)).toBeLessThanOrEqual(raids.energy.maxWithRewards);
      }
    }
  });
});

describe.each([
  ["live", CONTENT],
  ["fixture", FIXTURE],
])("daily, streak and missions (M7 §3.12): %s content", (_name, content) => {
  const { daily, eras } = content;
  const RAID_COUNTS = new Set(["raids", "bigBag", "safes"]);
  const eraIndex = (id: string | null) => (id === null ? 0 : eras.findIndex((e) => e.id === id));
  /** Missions open in the era at `index`: basic ones and those of this era or an earlier one. */
  const openIn = (index: number) => daily.missions.filter((m) => eraIndex(m.era) <= index);

  it("has missions with unique ids of known eras, positive whole targets, and one-raid raid missions", () => {
    expect(new Set(daily.missions.map((m) => m.id)).size).toBe(daily.missions.length);
    for (const m of daily.missions) {
      expect(eraIndex(m.era), m.id).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(m.target) && m.target >= 1, m.id).toBe(true);
      if (RAID_COUNTS.has(m.count)) expect(m.target, m.id).toBe(1);
    }
  });

  it("gives each era a mission of its own", () => {
    for (const era of eras) expect(daily.missions.some((m) => m.era === era.id), era.id).toBe(true);
  });

  it("has enough one-visit missions in every era for a win-back day (different counters, at most one raid mission)", () => {
    eras.forEach((era, index) => {
      const counters = new Set(openIn(index).filter((m) => m.oneVisit).map((m) => (RAID_COUNTS.has(m.count) ? "raid" : m.count)));
      expect(counters.size, era.id).toBeGreaterThanOrEqual(daily.missionsPerDay);
    });
  });

  it("keeps the perks' sums within perkCaps, with increasing milestones and gifts that never shrink", () => {
    const { milestones, perkCaps, repeatEveryDays } = daily.streak;
    for (const kind of Object.keys(perkCaps) as (keyof typeof perkCaps)[]) {
      const sum = milestones.reduce((total, m) => total + (m.perk?.[kind] ?? 0), 0);
      expect(sum, kind).toBeLessThanOrEqual(perkCaps[kind] + 1e-9);
    }
    expect(ascending(milestones.map((m) => m.day))).toBe(true);
    expect(milestones[0]!.day).toBeGreaterThan(1);
    expect(repeatEveryDays).toBeGreaterThan(0);
    milestones.forEach((m, i) => {
      for (const value of Object.values(m.perk ?? {})) if (typeof value === "number") expect(value).toBeGreaterThan(0);
      if (i === 0) return;
      const before = milestones[i - 1]!.gift;
      expect(m.gift.coins!.incomeSeconds, `day ${m.day}`).toBeGreaterThanOrEqual(before.coins!.incomeSeconds);
      expect(m.gift.coins!.maxGoalShare, `day ${m.day}`).toBeGreaterThanOrEqual(before.coins!.maxGoalShare);
      expect(m.gift.energy ?? 0, `day ${m.day}`).toBeGreaterThanOrEqual(before.energy ?? 0);
    });
  });

  it("has positive weights in the all-three bonus table, and gifts that give something", () => {
    expect(daily.allDoneTable.length).toBeGreaterThan(0);
    for (const { weight } of daily.allDoneTable) expect(weight).toBeGreaterThan(0);
    const gives = (r: Reward) => (r.coins?.incomeSeconds ?? 0) > 0 || (r.energy ?? 0) > 0 || r.turbo === true || (r.shields ?? 0) > 0;
    for (const r of [...daily.dayGifts, daily.gifts.reward, ...daily.allDoneTable.map((t) => t.reward), ...daily.missions.map((m) => m.reward)]) {
      expect(gives(r)).toBe(true);
    }
    expect(daily.dayGifts.length).toBeGreaterThan(0);
    expect(daily.missionsPerDay).toBe(3);
    expect(daily.gifts.perDay).toBeGreaterThan(0);
  });
});
