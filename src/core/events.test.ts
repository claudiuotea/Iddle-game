import { describe, expect, it, vi } from "vitest";
import { buyLevels, buyShopItem, hireMechanic, levelCost, tapLine, unlockLine } from "./actions";
import type { GameEvent } from "./events";
import { advanceProduction, tickWithEvents, tick } from "./production";
import { createInitialState, type GameState } from "./state";
import { ok, withLineFields } from "./testing";

vi.mock("../content", () => import("../content/fixture"));

const sumEarned = (events: GameEvent[]) =>
  events.reduce((sum, e) => sum + (e.type === "repairsCompleted" ? e.earned : 0), 0);

function busyState(): GameState {
  let s: GameState = { ...createInitialState(3), coins: 100_000 };
  s = ok(buyLevels(s, "bicycle", 30));
  s = ok(hireMechanic(s, "bicycle"));
  s = ok(unlockLine(s, "scooter"));
  s = ok(buyLevels(s, "scooter", 4));
  s = ok(buyShopItem(s, "proWrench"));
  s = ok(tapLine(s, "scooter"));
  return { ...s, coins: 0, stats: { ...s.stats, coinsEarnedThisRun: 0 } };
}

describe("game events", () => {
  it("tickWithEvents: the repairsCompleted earnings add up to the coin change (AC 17)", () => {
    let s = busyState();
    for (const dt of [0, 1 / 60, 0.25, 1.5, 3.7, 100, 12345.6]) {
      const { state, events } = tickWithEvents(s, dt);
      expect(sumEarned(events)).toBeCloseTo(state.coins - s.coins, 6);
      for (const e of events) expect(e).toMatchObject({ type: "repairsCompleted", via: "tick" });
      expect(state).toEqual(tick(s, dt));
      s = state;
    }
  });

  it("reports one event per line that finished repairs, with count and pay", () => {
    const s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 });
    const { events } = tickWithEvents(s, 4.5);
    expect(events).toEqual([{ type: "repairsCompleted", lineId: "bicycle", count: 3, earned: 30, via: "tick" }]);
    expect(tickWithEvents(s, 1).events).toEqual([]);
    expect(advanceProduction(s, 4.5).completed).toEqual([{ lineId: "bicycle", count: 3, earned: 30 }]);
  });

  it("a level bought between two ticks does not change the pay reported for an earlier repair (AC 17)", () => {
    const s = { ...withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0 }), coins: 1000 };
    const first = tickWithEvents(s, 1.5);
    expect(first.events).toEqual([{ type: "repairsCompleted", lineId: "bicycle", count: 1, earned: 10, via: "tick" }]);
    const bought = ok(buyLevels(first.state, "bicycle", 4));
    const second = tickWithEvents(bought, 1.5);
    expect(second.events).toEqual([{ type: "repairsCompleted", lineId: "bicycle", count: 1, earned: 18, via: "tick" }]);
    expect(first.events[0]).toMatchObject({ earned: 10 });
  });

  it("taps report tapped, and repairsCompleted with the pay when a repair finishes (AC 17)", () => {
    let s = createInitialState(1);
    const start = tapLine(s, "bicycle");
    expect(start.ok && start.events).toEqual([{ type: "tapped", lineId: "bicycle", totalTaps: 1 }]);
    s = ok(start);
    let total = 0;
    for (let i = 0; i < 20; i++) {
      s = { ...s, elapsedSeconds: s.elapsedSeconds + 1 };
      const r = tapLine(s, "bicycle");
      if (!r.ok) throw new Error(r.reason);
      expect(sumEarned(r.events)).toBe(r.state.coins - s.coins);
      total += sumEarned(r.events);
      s = r.state;
    }
    expect(total).toBe(2);
    expect(s.coins).toBe(2);
  });

  it("an automated line's tap that finishes a repair reports its pay", () => {
    const s = withLineFields(createInitialState(1), "bicycle", { level: 5, hasMechanic: true, repairing: true, progress: 0.97 });
    const r = tapLine(s, "bicycle");
    expect(r.ok && r.events).toEqual([
      { type: "tapped", lineId: "bicycle", totalTaps: 1 },
      { type: "repairsCompleted", lineId: "bicycle", count: 1, earned: 10, via: "tap" },
    ]);
  });

  it("purchases report what was bought and its price", () => {
    let s: GameState = { ...createInitialState(1), coins: 1e6 };
    const unlock = unlockLine(s, "scooter");
    expect(unlock.ok && unlock.events).toEqual([{ type: "lineUnlocked", lineId: "scooter", cost: 100 }]);
    s = ok(unlock);
    const levels = buyLevels(s, "bicycle", 4);
    expect(levels.ok && levels.events).toEqual([{ type: "levelsBought", lineId: "bicycle", count: 4, cost: levelCost(s, "bicycle", 4), level: 5 }]);
    s = ok(levels);
    const hire = hireMechanic(s, "bicycle");
    expect(hire.ok && hire.events).toEqual([{ type: "mechanicHired", lineId: "bicycle", cost: 50, mechanicsOwned: 1 }]);
    s = ok(buyLevels(ok(hire), "scooter", 4));
    const hire2 = hireMechanic(s, "scooter");
    expect(hire2.ok && hire2.events).toEqual([{ type: "mechanicHired", lineId: "scooter", cost: 800, mechanicsOwned: 2 }]);
    const shop = buyShopItem(s, "proWrench");
    expect(shop.ok && shop.events).toEqual([{ type: "shopItemBought", itemId: "proWrench", cost: 250 }]);
  });
});
