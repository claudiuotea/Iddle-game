import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { startState, typicalStart } from "../core/eraStart";
import { TURBO_CARDS, getTurbo, pickTurboCard } from "../core/turbo";
import { getGarageView } from "../core/view";
import { unlockLine } from "../core/actions";
import { ok } from "../core/testing";
import type { GameState } from "../core/state";
import { effectChips, formatClock, saleMark, turboButtonTexts, turboCardTexts } from "./turboTexts";

const factory = (turbo: Partial<GameState["turbo"]> = {}): GameState => {
  const s = startState(1, typicalStart("factory", CONTENT), CONTENT);
  return { ...s, turbo: { ...s.turbo, cards: [...TURBO_CARDS], ...turbo } };
};
const locked = (s: GameState) => getGarageView(s).lines.find((l) => l.isNextUnlock)!;
const FULL = CONTENT.turbo.tapsToFill;

describe("Turbo texts", () => {
  it("counts down and never shows 0:00 while something runs", () => {
    expect([102, 60, 59.2, 5, 0.01].map(formatClock)).toEqual(["1:42", "1:00", "1:00", "0:05", "0:01"]);
  });

  it("shows the button only from its era on", () => {
    expect(turboButtonTexts(getTurbo(startState(1, typicalStart("workshop", CONTENT), CONTENT)))).toBeNull();
    expect(turboButtonTexts(getTurbo(factory({ charge: 32.7 })))).toMatchObject({ kind: "filling", label: "TURBO", message: `Tap vehicles to fill the Turbo: 32/${FULL}` });
    expect(turboButtonTexts(getTurbo(factory({ charge: FULL })))).toEqual({ kind: "full", fill: 1, label: "READY!", message: null });
    expect(turboButtonTexts(getTurbo(factory({ restSeconds: 601 })))).toMatchObject({ kind: "resting", label: "11m", message: "The Turbo needs a rest: 11 minutes" });
    expect(turboButtonTexts(getTurbo(factory({ restSeconds: 20 })))!.message).toBe("The Turbo needs a rest: 1 minute");
  });

  it("says why the sale can't be picked", () => {
    const sale = (s: GameState) => turboCardTexts(getTurbo(s)).find((c) => c.card === "sale")!;
    expect(sale(factory())).toMatchObject({ title: "Sale −10%", value: "for 30 s", available: true });
    expect(sale(factory({ sale: { savingLeft: 5, secondsLeft: 30, started: false } }))).toMatchObject({ value: "Already on", available: false });
  });

  it("shows what runs; a waiting sale has no clock", () => {
    expect(effectChips(getTurbo(factory()))).toEqual([]);
    const both = factory({ boostSeconds: 102, sale: { savingLeft: 5, secondsLeft: 30, started: false } });
    expect(effectChips(getTurbo(both))).toEqual([
      { key: "boost", text: "×2 INCOME  1:42", secondsLeft: 102 },
      { key: "sale", text: "SALE −10%", secondsLeft: null },
    ]);
    const running = factory({ sale: { savingLeft: 5, secondsLeft: 24, started: true } });
    expect(effectChips(getTurbo(running))[0]!.text).toBe("SALE −10%  0:24");
  });

  it("marks a price with what the sale really takes off", () => {
    expect([0, 0.004, 0.0996, 0.1].map(saleMark)).toEqual([null, null, "−10%", "−10%"]);
    const before = factory({ charge: FULL });
    expect(locked(before).unlockSaleOff).toBe(0);
    const full = locked(before).unlockCost;
    const limited = factory({ sale: { savingLeft: full * 0.03, secondsLeft: 30, started: false } });
    expect(saleMark(locked(limited).unlockSaleOff)).toBe("−3%");
    // The shown price is the charged price.
    const onSale = factory({ sale: { savingLeft: full, secondsLeft: 30, started: false } });
    const view = locked(onSale);
    expect(saleMark(view.unlockSaleOff)).toBe("−10%");
    const rich = { ...onSale, coins: full };
    expect(ok(unlockLine(rich, view.id)).coins).toBeCloseTo(full - view.unlockCost, 6);
  });

  it("a purchase that saves nothing neither starts the sale's clock nor uses it up (QA finding 1)", () => {
    const price = locked(factory()).unlockCost;
    const tiny = { ...factory({ sale: { savingLeft: price * 0.0001, secondsLeft: 30, started: false } }), coins: price };
    expect(locked(tiny).unlockCost).toBe(price);
    expect(ok(unlockLine(tiny, locked(tiny).id)).turbo.sale).toEqual(tiny.turbo.sale);
  });

  it("the bag's number is what it pays", () => {
    const s = factory({ charge: FULL });
    const { amount } = getTurbo(s).bag;
    expect(ok(pickTurboCard(s, "bag")).coins - s.coins).toBeCloseTo(amount, 6);
  });
});
