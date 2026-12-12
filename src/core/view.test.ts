import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyLevels, levelCost, maxAffordableLevels } from "./actions";
import { createInitialState, freshLines, type GameState } from "./state";
import { ok, withLineFields } from "./testing";
import { getDepositView, getGarageView, getGoal } from "./view";

vi.mock("../content", () => import("../content/fixture"));

/** The live content, for its pay milestones (the fixture has only speed bonuses). */
const { CONTENT: LIVE } = await vi.importActual<typeof import("../content")>("../content");

const rich = (coins: number, s: GameState = createInitialState(1)): GameState => ({ ...s, coins });
const unlockAll = (s: GameState) => withLineFields(withLineFields(s, "scooter", { level: 1 }), "motorbike", { level: 1 });

describe("getGarageView", () => {
  it("describes a new game", () => {
    const v = getGarageView(createInitialState(1));
    expect(v.era).toEqual({ index: 0, count: 3, name: "Garage", phrase: { the: "the Garage", in: "in the Garage" }, run: 1 });
    expect(v).toMatchObject({ blueprints: 0, incomeBonus: 0 });
    expect(v.coins).toBe(0);
    expect(v.incomePerSecond).toBe(0);
    expect(v.lines.map((l) => [l.id, l.status, l.isNextUnlock])).toEqual([
      ["bicycle", "manual", false],
      ["scooter", "locked", true],
      ["motorbike", "locked", false],
    ]);
    const bike = v.lines[0]!;
    expect(bike).toMatchObject({
      level: 1, repairing: false, progress: 0, repairSeconds: 1.5, payPerRepair: 2,
      levelCount: 1, levelCost: 5, canBuyLevel: false, payGain: 2, incomeGain: 0,
      nextMilestone: { level: 10, stat: "speed", multiplier: 2 }, previousMilestone: 0, mechanicAvailable: false, mechanicCost: 50, canHireMechanic: false,
      mechanicLevel: 5,
    });
    expect(v.lines[1]).toMatchObject({ unlockCost: 100, canUnlock: false, basePayPerRepair: 40 });
    expect(v.lines[2]).toMatchObject({ unlockCost: 1500, canUnlock: false, basePayPerRepair: 500 });
  });

  it("marks what is affordable", () => {
    const v = getGarageView(rich(100, withLineFields(createInitialState(1), "bicycle", { level: 5 })));
    expect(v.lines[0]).toMatchObject({ canBuyLevel: true, mechanicAvailable: true, canHireMechanic: true });
    expect(v.lines[1]!.canUnlock).toBe(true);
    expect(v.lines[2]!.canUnlock).toBe(false); // not the next line
  });

  it("tracks the milestone range", () => {
    const at = (lv: number) => getGarageView(withLineFields(createInitialState(1), "bicycle", { level: lv })).lines[0]!;
    expect(at(18)).toMatchObject({ previousMilestone: 10, nextMilestone: { level: 25 } });
    expect(at(25)).toMatchObject({ previousMilestone: 25, nextMilestone: { level: 50 } });
    expect(at(200)).toMatchObject({ previousMilestone: 200, nextMilestone: null });
  });

  it("shows the automated state and income", () => {
    const s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true });
    const v = getGarageView(s);
    expect(v.lines[0]!.status).toBe("automated");
    expect(v.lines[0]!.incomePerSecond).toBeCloseTo(10 / 1.5, 12);
    expect(v.incomePerSecond).toBeCloseTo(10 / 1.5, 12);
    expect(v.lines[0]!.canHireMechanic).toBe(false);
  });

  it("prices the buy amount ×1 / ×10 / Max", () => {
    const s = rich(200);
    const x10 = getGarageView(s, 10).lines[0]!;
    expect(x10.levelCount).toBe(10);
    expect(x10.levelCost).toBeCloseTo(levelCost(s, "bicycle", 10), 12);
    expect(x10.payGain).toBe(20);
    const max = getGarageView(s, "max").lines[0]!;
    expect(max.levelCount).toBe(maxAffordableLevels(s, "bicycle"));
    expect(max.canBuyLevel).toBe(true);
    // Max with nothing affordable shows one level, disabled.
    expect(getGarageView(rich(1), "max").lines[0]).toMatchObject({ levelCount: 1, levelCost: 5, canBuyLevel: false });
  });

  it("includes shop multipliers in the pay preview", () => {
    const v = getGarageView({ ...createInitialState(1), shopOwned: ["proWrench"] });
    expect(v.lines[0]).toMatchObject({ payPerRepair: 4, payGain: 4 });
  });

  it("promises the real gain of the level button, milestones and Blueprints included (M4a AC 9)", () => {
    for (const hasMechanic of [false, true]) {
      for (const level of [1, 9, 24, 70, 74, 95, 99, 480]) {
        for (const amount of [1, 10, "max"] as const) {
          const line = withLineFields(createInitialState(1), "bicycle", { level, hasMechanic, repairing: hasMechanic });
          const s = { ...line, coins: 1e200, blueprints: 7, shopOwned: ["proWrench"] };
          const before = getGarageView(s, amount, LIVE).lines[0]!;
          const after = getGarageView(ok(buyLevels(s, "bicycle", before.levelCount, LIVE)), amount, LIVE).lines[0]!;
          expect(before.payGain).toBe(after.payPerRepair - before.payPerRepair);
          expect(before.incomeGain).toBe(after.incomePerSecond - before.incomePerSecond);
          expect(before.incomeGain > 0).toBe(hasMechanic);
        }
      }
    }
    // Level 75 doubles the pay, level 100 only the speed.
    const at = (level: number) => getGarageView(withLineFields(createInitialState(1), "bicycle", { level }), 1, LIVE).lines[0]!;
    expect(at(74).payGain).toBe(75 * 2 - 74);
    expect(at(99).payGain).toBe(2);
    expect(at(99).repairSeconds).toBe(at(100).repairSeconds * 2);
  });

  it("shows Blueprints and the income by hand", () => {
    const s = withLineFields(withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }), "scooter", { level: 2 });
    const v = getGarageView({ ...s, blueprints: 6 });
    expect(v.blueprints).toBe(6);
    expect(v.incomeBonus).toBeCloseTo(0.3, 12);
    expect(v.incomePerSecond).toBeCloseTo((1.3 * 10) / 1.5, 9);
    expect(v.handIncomePerSecond).toBeCloseTo((1.3 * 80) / 4, 9);
    // The deposit only counts mechanics.
    expect(v.deposit.fillRatePerSecond).toBe(v.incomePerSecond);
  });

  it("lists the shop by cost with owned, locked and affordable flags", () => {
    const s = rich(700, { ...createInitialState(1), shopOwned: ["proWrench"] });
    const v = getGarageView(s);
    expect(v.shop.map((i) => i.cost)).toEqual([...v.shop.map((i) => i.cost)].sort((a, b) => a - b));
    expect(v.shop.find((i) => i.id === "proWrench")).toMatchObject({ owned: true, canBuy: false, targetName: "Bicycle", lockedLineName: null });
    expect(v.shop.find((i) => i.id === "tapGloves")).toMatchObject({ owned: false, canBuy: true, targetName: "Taps", stat: "tapPower", multiplier: 2 });
    expect(v.shop.find((i) => i.id === "fastPump")).toMatchObject({ canBuy: false, lockedLineName: "Scooter", targetName: "Scooter" });
    expect(v.shop.find((i) => i.id === "garageLights")!.targetName).toBe("All lines");
    expect(v.shopOwnedCount).toBe(1);
    expect(v.shopAffordableCount).toBe(1);
  });
});

describe("getGoal", () => {
  it("is the next locked line first", () => {
    expect(getGoal(createInitialState(1))).toEqual({ kind: "unlockLine", id: "scooter", name: "Scooter", cost: 100, canBuy: false, etaSeconds: 75, saleOff: 0 });
    expect(getGoal(rich(150))).toMatchObject({ id: "scooter", canBuy: true, etaSeconds: 0 });
  });

  it("estimates the wait from the income, lines by hand included", () => {
    const manual = withLineFields(rich(40), "scooter", { level: 1 });
    expect(getGoal(manual).etaSeconds).toBeCloseTo((1500 - 40) / (2 / 1.5 + 40 / 4), 9);
    const s = rich(40, withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }));
    const goal = getGoal(s);
    expect(goal.kind).toBe("unlockLine");
    expect(goal.etaSeconds).toBeCloseTo(60 / (10 / 1.5), 9);
  });

  it("is the cheapest available shop item once all lines are unlocked", () => {
    const s = unlockAll({ ...createInitialState(1), shopOwned: ["proWrench"] });
    expect(getGoal(s)).toMatchObject({ kind: "shopItem", id: "tapGloves", cost: 600 });
  });

  it("is the era goal when everything is bought, with the waiting time by hand", () => {
    const s = unlockAll(createInitialState(1));
    const all = getGarageView(s).shop.map((i) => i.id);
    // Every line: pay ×2 × 3 × 2, speed ×2 × 2.
    const income = 12 * 4 * (2 / 1.5 + 40 / 4 + 500 / 10);
    const goal = getGoal({ ...s, shopOwned: all });
    expect(goal).toMatchObject({ kind: "eraGoal", id: "yard:1", name: "Move to the Workshop", cost: 250_000, canBuy: false });
    expect(goal.etaSeconds).toBeCloseTo(250_000 / income, 9);
  });

  it("is the era goal as soon as it can be paid, even with Shop items left, but after the lines (M4a AC 11)", () => {
    const s = unlockAll(rich(250_000));
    expect(getGoal(s)).toEqual({ kind: "eraGoal", id: "yard:1", name: "Move to the Workshop", cost: 250_000, canBuy: true, etaSeconds: 0, saleOff: 0 });
    expect(getGoal({ ...s, coins: 249_999 })).toMatchObject({ kind: "shopItem", id: "proWrench" });
    expect(getGoal(rich(250_000))).toMatchObject({ kind: "unlockLine", id: "scooter" });
  });

  it("skips Shop items that cost as much as the era goal or more (M4a AC 11)", () => {
    const content = structuredClone(CONTENT);
    content.eras[0]!.goal.cost = 250;
    expect(getGoal(unlockAll(rich(0)), content)).toMatchObject({ kind: "eraGoal", cost: 250, canBuy: false });
    content.eras[0]!.goal.cost = 251;
    expect(getGoal(unlockAll(rich(0)), content)).toMatchObject({ kind: "shopItem", id: "proWrench" });
  });

  it("numbers the runs of the last era", () => {
    const lines = freshLines(2);
    lines.lander!.level = 1;
    const moon: GameState = { ...createInitialState(1), eraIndex: 2, lines, shopOwned: ["moonBoots"] };
    expect(getGoal(moon)).toMatchObject({ id: "moon:2", name: "Jump to Moon 2", cost: 10_000_000_000 });
    const third = { ...moon, lastEraRuns: 2 };
    expect(getGoal(third)).toMatchObject({ id: "moon:4", name: "Jump to Moon 4", cost: 13_000_000_000 });
    expect(getGarageView(third).era).toMatchObject({ index: 2, count: 3, run: 3 });
  });
});

describe("getDepositView", () => {
  const b5 = (s: GameState = createInitialState(1)) => withLineFields(s, "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 });

  it("shows an empty deposit on a new game with the first cap and the next level", () => {
    const v = getDepositView(createInitialState(1));
    expect(v).toEqual({
      amount: 0,
      filledSeconds: 0,
      capSeconds: 7200,
      full: false,
      fillRatePerSecond: 0,
      earnsAway: false,
      capLevel: 0,
      capHours: [2, 3, 4, 5, 6, 8],
      capAmount: 0,
      nextCapAmount: 0,
      nextCapHours: 3,
      nextCapCost: 2000,
      nextCapOpensIn: null,
      canUpgrade: false,
    });
    expect(getGarageView(createInitialState(1)).deposit).toEqual(v);
  });

  it("shows a full deposit, the fill rate and what each cap holds", () => {
    const s: GameState = { ...b5(), coins: 2000, deposit: { amount: 48_000, filledSeconds: 7200, capLevel: 0 } };
    const v = getDepositView(s);
    expect(v).toMatchObject({ amount: 48_000, full: true, earnsAway: true, canUpgrade: true, capAmount: 48_000, nextCapAmount: 72_000 });
    expect(v.fillRatePerSecond).toBeCloseTo(10 / 1.5, 12);
    expect(getDepositView({ ...s, deposit: { ...s.deposit, filledSeconds: 7199 } }).full).toBe(false);
  });

  it("shows a level of a later era without price or upgrade, and names the era (M4a AC 10)", () => {
    const content = structuredClone(CONTENT);
    content.deposit.capLevels[1]!.era = "moon";
    const s = { ...createInitialState(1), coins: 1e12 };
    const locked = { nextCapHours: 3, nextCapCost: null, nextCapOpensIn: "on the Moon", canUpgrade: false };
    expect(getDepositView(s, content)).toMatchObject(locked);
    expect(getDepositView({ ...s, eraIndex: 1, lines: freshLines(1) }, content)).toMatchObject(locked);
    expect(getDepositView({ ...s, eraIndex: 2, lines: freshLines(2) }, content)).toMatchObject({ nextCapCost: 2000, nextCapOpensIn: null, canUpgrade: true });
  });

  it("has no next level at the top cap", () => {
    const v = getDepositView({ ...createInitialState(1), coins: 1e12, deposit: { amount: 0, filledSeconds: 0, capLevel: 5 } });
    expect(v).toMatchObject({ capSeconds: 28_800, nextCapHours: null, nextCapCost: null, nextCapOpensIn: null, nextCapAmount: null, canUpgrade: false });
  });
});
