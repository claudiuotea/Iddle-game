import { describe, expect, it, vi } from "vitest";
import { levelCost, maxAffordableLevels } from "./actions";
import { createInitialState, type GameState } from "./state";
import { withLineFields } from "./testing";
import { getDepositView, getGarageView, getGoal } from "./view";

vi.mock("../content", () => import("../content/fixture"));

const rich = (coins: number, s: GameState = createInitialState(1)): GameState => ({ ...s, coins });
const unlockAll = (s: GameState) => withLineFields(withLineFields(s, "scooter", { level: 1 }), "motorbike", { level: 1 });

describe("getGarageView", () => {
  it("describes a new game", () => {
    const v = getGarageView(createInitialState(1));
    expect(v.eraName).toBe("Garage");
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
      levelCount: 1, levelCost: 5, canBuyLevel: false, payGain: 2,
      nextMilestone: 10, previousMilestone: 0, mechanicAvailable: false, mechanicCost: 50, canHireMechanic: false,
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
    expect(at(18)).toMatchObject({ previousMilestone: 10, nextMilestone: 25 });
    expect(at(25)).toMatchObject({ previousMilestone: 25, nextMilestone: 50 });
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
    expect(getGoal(createInitialState(1))).toEqual({ kind: "unlockLine", id: "scooter", name: "Scooter", cost: 100, canBuy: false, etaSeconds: null });
    expect(getGoal(rich(150))).toMatchObject({ id: "scooter", canBuy: true, etaSeconds: 0 });
  });

  it("estimates the wait from income per second", () => {
    const s = rich(40, withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true }));
    const goal = getGoal(s);
    expect(goal.kind).toBe("unlockLine");
    if (goal.kind !== "none") expect(goal.etaSeconds).toBeCloseTo(60 / (10 / 1.5), 9);
  });

  it("is the cheapest available shop item once all lines are unlocked", () => {
    const s = unlockAll({ ...createInitialState(1), shopOwned: ["proWrench"] });
    expect(getGoal(s)).toMatchObject({ kind: "shopItem", id: "tapGloves", cost: 600 });
  });

  it("is none when everything is bought", () => {
    const s = unlockAll(createInitialState(1));
    const all = getGarageView(s).shop.map((i) => i.id);
    expect(getGoal({ ...s, shopOwned: all })).toEqual({ kind: "none" });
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

  it("has no next level at the top cap", () => {
    const v = getDepositView({ ...createInitialState(1), coins: 1e12, deposit: { amount: 0, filledSeconds: 0, capLevel: 5 } });
    expect(v).toMatchObject({ capSeconds: 28_800, nextCapHours: null, nextCapCost: null, nextCapAmount: null, canUpgrade: false });
  });
});
