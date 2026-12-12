import { describe, expect, it, vi } from "vitest";
import { buyDepositCap, depositCapCost } from "./deposit";
import { buyLevels, buyShopItem, eraGoalCost, hireMechanic, levelCost, mechanicCost, shopItemCost, tapLine, unlockCost, unlockLine } from "./actions";
import { changeEra, previewEraChange } from "./eraChange";
import { returnFromAway } from "./offline";
import { handIncomePerSecond, incomePerSecond, tick, tickWithEvents } from "./production";
import { createInitialState, freshLines, type GameState, type TurboState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";
import { TURBO_CARDS, getTurbo, pickTurboCard } from "./turbo";
import { getDepositView, getGarageView, getGoal } from "./view";

vi.mock("../content", () => import("../content/fixture"));

/** In the Yard, the fixture's Turbo era. Cart level 5 with a mechanic: 1,000 per 2 s. */
const yard = (turbo: Partial<TurboState> = {}, fields: Partial<GameState> = {}): GameState => {
  const s = createInitialState(1);
  const inYard = { ...s, eraIndex: 1, lines: freshLines(1), turbo: { ...s.turbo, ...turbo }, wallClock: { lastSeenMs: 0, firstSeenMs: 0 } };
  return { ...withLineFields(inYard, "cart", { level: 5, hasMechanic: true, repairing: true }), ...fields };
};
const FULL = { charge: 50, cards: [...TURBO_CARDS] };

describe("the meter (M4b §3.3)", () => {
  it("doesn't exist before its era (AC 4)", () => {
    const garage = tick(createInitialState(1), 1000);
    expect(garage.turbo).toEqual(createInitialState(1).turbo);
    expect(ok(tapLine(garage, "bicycle")).turbo.charge).toBe(0);
    expect(getTurbo(garage).open).toBe(false);
    expect(pickTurboCard({ ...garage, turbo: { ...garage.turbo, ...FULL } }, "bag")).toEqual({ ok: false, reason: "turboNotFull" });
  });

  it("fills with 50 accepted taps; taps over the limit don't count", () => {
    let s = yard();
    let accepted = 0;
    const events: string[] = [];
    for (let i = 0; i < 400 && s.turbo.charge < 49.99; i++) {
      const r = tapLine(s, "cart");
      if (r.ok) {
        s = r.state;
        accepted++;
        events.push(...r.events.map((e) => e.type));
      } else s = { ...s, elapsedSeconds: s.elapsedSeconds + 0.25, recentTapTimes: s.recentTapTimes.filter((t) => t > s.elapsedSeconds - 0.75) };
    }
    expect(accepted).toBe(50);
    expect(events.filter((e) => e === "turboFull")).toHaveLength(1);
    expect(getTurbo(s).full).toBe(true);
  });

  it("fills by itself in 200 s of play, not while away, and only after its rest", () => {
    expect(tick(yard(), 100).turbo.charge).toBe(25);
    expect(getTurbo(tick(yard(), 200)).full).toBe(true);
    expect(tick(yard({ restSeconds: 60 }), 100).turbo).toMatchObject({ restSeconds: 0, charge: 10 });
    expect(ok(tapLine(yard({ restSeconds: 60 }), "cart")).turbo.charge).toBe(0);
    for (const seconds of [50, 900]) expect(returnFromAway(yard({ restSeconds: 1000, charge: 0 }), seconds * 1000).state.turbo).toMatchObject({ restSeconds: 1000 - seconds, charge: 0 });
  });
});

describe("the cards", () => {
  it("each empties the meter and starts the rest; an empty meter gives nothing", () => {
    for (const card of TURBO_CARDS) {
      expect(ok(pickTurboCard(deepFreeze(yard(FULL)), card)).turbo).toMatchObject({ charge: 0, restSeconds: 1200 });
      expect(pickTurboCard(yard({ charge: 49.9 }), card)).toEqual({ ok: false, reason: "turboNotFull" });
    }
  });

  it("the coin bag adds exactly what it shows, at most 1% of the era goal", () => {
    const s = yard(FULL);
    expect(getTurbo(s).bag.amount).toBe(180 * 500);
    const after = ok(pickTurboCard(s, "bag"));
    expect(after.coins).toBe(90_000);
    expect(after.stats.coinsEarnedThisRun).toBe(90_000);
    expect(getTurbo(withLineFields(s, "cart", { level: 1000 })).bag.amount).toBe(1_000_000);
  });

  it("the boost doubles pay for 3 minutes of play; one long step pays the same as many short ones (AC 5)", () => {
    const s = ok(pickTurboCard(yard(FULL), "boost"));
    expect(incomePerSecond(s)).toBe(1000);
    const long = tickWithEvents(s, 600);
    expect(long.state.coins).toBeCloseTo(180 * 1000 + 420 * 500, 3);
    expect(long.events.filter((e) => e.type === "repairsCompleted")).toEqual([{ type: "repairsCompleted", lineId: "cart", count: 300, earned: 390_000, via: "tick" }]);
    let short = s;
    for (let i = 0; i < 2400; i++) short = tick(short, 0.25);
    expect(short.coins).toBeCloseTo(long.state.coins, 3);
    expect(short.turbo.boostSeconds).toBe(0);
    // The same card again adds its time.
    expect(ok(pickTurboCard({ ...s, turbo: { ...s.turbo, ...FULL } }, "boost")).turbo.boostSeconds).toBe(360);
  });

  it("a boost changes no forecast, and time away pays the normal income (AC 6)", () => {
    const normal = yard({}, { coins: 100 });
    const boosted = yard({ boostSeconds: 100 }, { coins: 100 });
    expect(getDepositView(boosted)).toEqual(getDepositView(normal));
    expect(getGoal(boosted)).toEqual(getGoal(normal));
    expect(previewEraChange(boosted)).toEqual(previewEraChange(normal));
    expect(getTurbo(boosted).bag).toEqual(getTurbo(normal).bag);
    for (const seconds of [50, 7200]) {
      const away = returnFromAway(boosted, seconds * 1000);
      expect(away.report).toEqual(returnFromAway(normal, seconds * 1000).report);
      expect(away.state.turbo.boostSeconds).toBe(100);
    }
  });
});

describe("the sale (AC 7)", () => {
  const onSale = (savingLeft: number, fields: Partial<GameState> = {}) => yard({ sale: { savingLeft, secondsLeft: 30, started: false } }, { coins: 1e9, ...fields });

  it("takes 10% off vehicles, mechanics and Shop items, and charges the price it shows", () => {
    const s = onSale(1e9);
    const view = getGarageView(s);
    expect(unlockCost(s, "van")).toBe(18_000);
    expect(shopItemCost(s, "cartPaint")).toBe(45_000);
    expect(mechanicCost(s, "van")).toBe(90_000);
    expect(view.lines[1]!.unlockCost).toBe(18_000);
    expect(getGoal({ ...s, coins: 0 }).cost).toBe(18_000);
    const van = ok(unlockLine(s, "van"));
    expect(van.coins).toBe(1e9 - 18_000);
    expect(van.turbo.sale).toEqual({ savingLeft: 1e9 - 2000, secondsLeft: 30, started: true });
    expect(ok(buyShopItem(van, "cartPaint")).coins).toBe(1e9 - 18_000 - 45_000);
    expect(ok(hireMechanic(withLineFields(van, "van", { level: 5 }), "van")).coins).toBe(1e9 - 18_000 - 90_000);
  });

  it("leaves levels, deposit levels and the era goal alone, and they don't start the clock", () => {
    const s = onSale(1e9);
    const normal = yard({}, { coins: 1e9 });
    expect(levelCost(s, "cart", 3)).toBe(levelCost(normal, "cart", 3));
    expect(depositCapCost(s, 1)).toBe(depositCapCost(normal, 1));
    expect(eraGoalCost(s)).toBe(eraGoalCost(normal));
    expect(ok(buyLevels(s, "cart", 3)).turbo.sale!.started).toBe(false);
    expect(ok(buyDepositCap(s)).turbo.sale!.started).toBe(false);
  });

  it("waits for the first purchase, then ends after 30 s of play", () => {
    const s = onSale(1e9);
    expect(tick(s, 1000).turbo.sale).toEqual(s.turbo.sale);
    const started = ok(unlockLine(s, "van"));
    expect(tick(started, 29.5).turbo.sale!.secondsLeft).toBe(0.5);
    expect(tick(started, 30).turbo.sale).toBeNull();
    expect(returnFromAway(started, 3_600_000).state.turbo.sale).toEqual(started.turbo.sale);
  });

  it("never saves more than its limit in total", () => {
    const s = onSale(3000);
    const van = ok(unlockLine(s, "van")); // saves 2,000
    expect(shopItemCost(van, "cartPaint")).toBe(49_000);
    const paint = ok(buyShopItem(van, "cartPaint"));
    expect(1e9 - paint.coins).toBe(20_000 + 50_000 - 3000);
    expect(paint.turbo.sale).toBeNull();
    expect(shopItemCost(paint, "yardLights")).toBe(10_000_000);
  });

  it("is worth 3 minutes of income, one at a time, and not offered when nothing is left to buy", () => {
    const s = yard(FULL);
    const picked = ok(pickTurboCard(s, "sale"));
    expect(picked.turbo.sale).toEqual({ savingLeft: 90_000, secondsLeft: 30, started: false });
    expect(pickTurboCard({ ...picked, turbo: { ...picked.turbo, ...FULL } }, "sale")).toEqual({ ok: false, reason: "cardUnavailable" });
    const done = withLineFields({ ...s, shopOwned: ["cartPaint", "yardLights"] }, "van", { level: 5, hasMechanic: true, repairing: true });
    expect(getTurbo(done).sale.available).toBe(false);
    expect(getTurbo(withLineFields(done, "van", { hasMechanic: false })).sale.available).toBe(true);
  });
});

it("an era change keeps the meter and its rest, and ends boost and sale (AC 8)", () => {
  const s = yard({ charge: 20, boostSeconds: 50, sale: { savingLeft: 5, secondsLeft: 9, started: true } }, { coins: 2e8 });
  const preview = previewEraChange(s);
  const next = ok(changeEra(s));
  expect(next.turbo).toEqual({ charge: 20, cards: [], restSeconds: 0, boostSeconds: 0, sale: null });
  expect([next.coins, next.blueprints]).toEqual([preview.carried, preview.blueprintsAfter]);
  expect(ok(changeEra(yard({ restSeconds: 77 }, { coins: 2e8 }))).turbo.restSeconds).toBe(77);
  expect(handIncomePerSecond(next)).toBeGreaterThan(0);
});
