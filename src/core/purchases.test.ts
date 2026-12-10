import { describe, expect, it, vi } from "vitest";
import { CONTENT } from "../content";
import type { GameEvent } from "./events";
import { applyPurchase, purchaseOptions, type PurchaseOption } from "./purchases";
import { createRng, type Rng } from "./rng";
import { createInitialState, type GameState } from "./state";
import { deepFreeze, ok, withLineFields } from "./testing";
import { getGarageView } from "./view";

vi.mock("../content", () => import("../content/fixture"));

const ERA = CONTENT.eras[0]!;

/** Every purchase that exists in the era, possible now or not. */
function everyPurchase(s: GameState): PurchaseOption[] {
  const rest = { cost: 0, affordable: false };
  return [
    ...ERA.lines.flatMap(({ id: lineId }): PurchaseOption[] => [
      { kind: "unlockLine", lineId, ...rest },
      { kind: "mechanic", lineId, ...rest },
      { kind: "levels", lineId, count: 1, ...rest },
    ]),
    ...ERA.shop.map(({ id: itemId }): PurchaseOption => ({ kind: "shopItem", itemId, ...rest })),
    { kind: "depositCap", level: s.deposit.capLevel + 1, ...rest },
  ];
}

const key = (o: PurchaseOption) => [o.kind, "lineId" in o ? o.lineId : "itemId" in o ? o.itemId : o.level].join(":");

/** States reached by buying random things, with random coins (often exactly a price, or just below it). */
function* reachableStates(rng: Rng): Generator<GameState> {
  for (let game = 0; game < 40; game++) {
    let s = createInitialState(game);
    for (let step = 0; step < 60; step++) {
      const options = purchaseOptions(s);
      const pick = options[rng.int(0, options.length - 1)]!;
      const coins = [pick.cost, pick.cost - 0.01, 10 ** (rng.next() * 7), 0][rng.int(0, 3)]!;
      yield deepFreeze({ ...s, coins });
      s = { ...ok(applyPurchase({ ...s, coins: pick.cost }, pick)), coins: 0 };
    }
  }
}

describe("purchaseOptions", () => {
  it("lists what a new player can buy", () => {
    const s = { ...createInitialState(1), coins: 5 };
    const options = purchaseOptions(s);
    expect(options.slice(0, 2)).toEqual([
      { kind: "unlockLine", lineId: "scooter", cost: 100, affordable: false },
      { kind: "levels", lineId: "bicycle", count: 1, cost: 5, affordable: true },
    ]);
    // Items for locked lines, mechanics below level 5 and owned things are not listed.
    expect(options.map(key)).toEqual([
      "unlockLine:scooter",
      "levels:bicycle",
      "shopItem:proWrench",
      "shopItem:tapGloves",
      "shopItem:chainOil",
      "shopItem:garageLights",
      "shopItem:airCompressor",
      "shopItem:neonSign",
      "depositCap:1",
    ]);
    const hired = withLineFields(s, "bicycle", { level: 5 });
    expect(purchaseOptions(hired).map(key)).toContain("mechanic:bicycle");
    expect(purchaseOptions(withLineFields(hired, "bicycle", { hasMechanic: true })).map(key)).not.toContain("mechanic:bicycle");
  });

  it("has no deposit cap option at the top level", () => {
    const s = { ...createInitialState(1), deposit: { amount: 0, filledSeconds: 0, capLevel: 5 } };
    expect(purchaseOptions(s).some((o) => o.kind === "depositCap")).toBe(false);
  });

  it("succeeds through applyPurchase exactly when affordable; everything not listed fails (AC 7)", () => {
    let succeeded = 0;
    for (const s of reachableStates(createRng(3))) {
      const options = purchaseOptions(s);
      for (const o of options) {
        expect(applyPurchase(s, o).ok).toBe(o.affordable);
        if (o.affordable) succeeded++;
      }
      const listed = new Set(options.map(key));
      const rich = { ...s, coins: 1e200 };
      for (const o of everyPurchase(s)) expect(applyPurchase(rich, o).ok).toBe(listed.has(key(o)));
    }
    expect(succeeded).toBeGreaterThan(1000);
  });

  it("agrees with the view: same availability, flags and prices (AC 4, AC 7)", () => {
    for (const s of reachableStates(createRng(4))) {
      const v = getGarageView(s);
      const fromView = new Map<string, { cost: number; affordable: boolean }>();
      for (const l of v.lines) {
        if (l.isNextUnlock) fromView.set(`unlockLine:${l.id}`, { cost: l.unlockCost, affordable: l.canUnlock });
        if (l.status !== "locked") fromView.set(`levels:${l.id}`, { cost: l.levelCost, affordable: l.canBuyLevel });
        if (l.status === "manual" && l.mechanicAvailable) fromView.set(`mechanic:${l.id}`, { cost: l.mechanicCost, affordable: l.canHireMechanic });
        // Nothing else is offered as buyable.
        if (!l.isNextUnlock) expect(l.canUnlock).toBe(false);
        if (l.status === "locked") expect(l.canBuyLevel || l.canHireMechanic).toBe(false);
      }
      for (const i of v.shop) {
        if (!i.owned && i.lockedLineName === null) fromView.set(`shopItem:${i.id}`, { cost: i.cost, affordable: i.canBuy });
        else expect(i.canBuy).toBe(false);
      }
      if (v.deposit.nextCapCost !== null) {
        fromView.set(`depositCap:${v.deposit.capLevel + 1}`, { cost: v.deposit.nextCapCost, affordable: v.deposit.canUpgrade });
      }
      const listed = new Map(purchaseOptions(s).map((o) => [key(o), { cost: o.cost, affordable: o.affordable }]));
      expect(listed).toEqual(new Map([...fromView].sort(([a], [b]) => [...listed.keys()].indexOf(a) - [...listed.keys()].indexOf(b))));
    }
  });
});

describe("applyPurchase", () => {
  it("takes exactly the listed price, and the event says the same (AC 4)", () => {
    const seen = new Set<string>();
    for (const s of reachableStates(createRng(5))) {
      for (const o of purchaseOptions(s)) {
        // Exactly the price in coins: anything charged on top would fail, anything less would leave change.
        const r = applyPurchase({ ...s, coins: o.cost }, o);
        if (!r.ok) throw new Error(`${key(o)} failed: ${r.reason}`);
        expect(r.state.coins).toBe(0);
        expect((r.events[0] as Extract<GameEvent, { cost: number }>).cost).toBe(o.cost);
        seen.add(o.kind);
      }
    }
    expect([...seen].sort()).toEqual(["depositCap", "levels", "mechanic", "shopItem", "unlockLine"]);
  });

  it("charges what the x10 and Max buttons show (AC 4)", () => {
    for (const s of reachableStates(createRng(6))) {
      for (const amount of [10, "max"] as const) {
        for (const l of getGarageView(s, amount).lines) {
          if (l.status === "locked") continue;
          const r = applyPurchase(s, { kind: "levels", lineId: l.id, count: l.levelCount, cost: l.levelCost, affordable: l.canBuyLevel });
          expect(r.ok).toBe(l.canBuyLevel);
          if (r.ok) expect(r.state.coins).toBe(s.coins - l.levelCost);
        }
      }
    }
  });
});
