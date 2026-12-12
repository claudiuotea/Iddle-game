import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import { buyDepositCap, collectDeposit, depositCapSeconds } from "./deposit";
import { applyPurchase, purchaseOptions } from "./purchases";
import { createInitialState, freshLines, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const withDeposit = (amount: number, filledSeconds = 7200, capLevel = 0, coins = 0): GameState => ({
  ...createInitialState(1),
  coins,
  deposit: { amount, filledSeconds, capLevel },
});

describe("deposit", () => {
  it("cap seconds follow the cap level (AC 1, AC 6)", () => {
    expect(depositCapSeconds(createInitialState(1))).toBe(7200);
    expect(CONTENT.deposit.capLevels.map((_, capLevel) => depositCapSeconds(withDeposit(0, 0, capLevel)))).toEqual([
      7200, 10800, 14400, 18000, 21600, 28800,
    ]);
    expect(() => depositCapSeconds(withDeposit(0, 0, 6))).toThrow(RangeError);
  });

  it("collect moves the deposit into coins and run earnings, and restarts the fill time (AC 5)", () => {
    const s = deepFreeze({ ...withDeposit(48_000, 7200, 0, 5), stats: { coinsEarnedThisRun: 5, totalTaps: 0 } });
    const r = collectDeposit(s);
    expect(r.ok && r.events).toEqual([{ type: "depositCollected", amount: 48_000 }]);
    const after = ok(r);
    expect(after.coins).toBe(48_005);
    expect(after.stats.coinsEarnedThisRun).toBe(48_005);
    expect(after.deposit).toEqual({ amount: 0, filledSeconds: 0, capLevel: 0 });
  });

  it("collect fails on an empty deposit and changes nothing (AC 5)", () => {
    const s = deepFreeze(withDeposit(0, 0));
    expect(collectDeposit(s)).toEqual({ ok: false, reason: "depositEmpty" });
  });

  it("buying the next cap level costs coins, keeps the deposit and raises the cap (AC 6)", () => {
    const s = deepFreeze(withDeposit(100, 3600, 0, 2000));
    const r = buyDepositCap(s);
    expect(r.ok && r.events).toEqual([{ type: "depositCapUpgraded", capLevel: 1, hours: 3, cost: 2000 }]);
    const after = ok(r);
    expect(after.coins).toBe(0);
    expect(after.deposit).toEqual({ amount: 100, filledSeconds: 3600, capLevel: 1 });
    expect(depositCapSeconds(after)).toBe(10_800);
  });

  it("buying a cap fails without coins, and at the top level (AC 6)", () => {
    expect(buyDepositCap(deepFreeze(withDeposit(0, 0, 0, 1999)))).toEqual({ ok: false, reason: "notEnoughCoins" });
    expect(buyDepositCap(deepFreeze(withDeposit(0, 0, 5, 1e12)))).toEqual({ ok: false, reason: "maxLevel" });
    // Every level in order, then the top.
    let s = withDeposit(0, 0, 0, 1e9);
    for (let level = 1; level < CONTENT.deposit.capLevels.length; level++) s = ok(buyDepositCap(s));
    expect(s.deposit.capLevel).toBe(5);
    expect(depositCapSeconds(s)).toBe(8 * 3600);
    expect(buyDepositCap(s)).toEqual({ ok: false, reason: "maxLevel" });
  });

  it("a level of a later era can't be bought before it, and a skipped one stays available (M4a AC 10)", () => {
    const content = structuredClone(CONTENT);
    content.deposit.capLevels[2]!.era = "yard";
    const at = (eraIndex: number, capLevel: number): GameState =>
      deepFreeze({ ...withDeposit(0, 0, capLevel, 1e12), eraIndex, lines: freshLines(eraIndex) });
    const locked = { ok: false, reason: "eraLocked" };
    expect(buyDepositCap(at(0, 1), content)).toEqual(locked);
    // Also without the coins: the era comes first.
    expect(buyDepositCap({ ...at(0, 1), coins: 0 }, content)).toEqual(locked);
    expect(purchaseOptions(at(0, 1), content).some((o) => o.kind === "depositCap")).toBe(false);
    expect(applyPurchase(at(0, 1), { kind: "depositCap", level: 2, cost: 0, affordable: true }, content)).toEqual(locked);
    for (const era of [1, 2]) {
      const skipped = ok(buyDepositCap(at(era, 0), content));
      expect(skipped.deposit.capLevel).toBe(1);
      expect(purchaseOptions(skipped, content)).toContainEqual({ kind: "depositCap", level: 2, cost: 20_000, affordable: true });
      expect(ok(buyDepositCap(skipped, content)).deposit.capLevel).toBe(2);
    }
  });

  it("collecting never lifts coins or run earnings above the limit (M4a AC 15)", () => {
    const { maxCoins } = CONTENT.saveLimits;
    const after = ok(collectDeposit({ ...withDeposit(maxCoins, 7200, 0, maxCoins), stats: { coinsEarnedThisRun: maxCoins, totalTaps: 0 } }));
    expect(after.coins).toBe(maxCoins);
    expect(after.stats.coinsEarnedThisRun).toBe(maxCoins);
  });

  it("cap prices come from the content passed in", () => {
    const content = structuredClone(CONTENT);
    content.deposit.capLevels[1]!.cost = 7;
    expect(ok(buyDepositCap(withDeposit(0, 0, 0, 7), content)).coins).toBe(0);
  });
});
