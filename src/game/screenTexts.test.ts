import { describe, expect, it, vi } from "vitest";
import { createInitialState, type GameState } from "../core/state";
import { withLineFields } from "../core/testing";
import { getGarageView, type BuyAmount } from "../core/view";
import { eraButtonTexts, eraTitle, goalStripData, incomeTexts, levelGainText, navPlaces } from "./screenTexts";

vi.mock("../content", () => import("../content/fixture"));

const start = (fields: Partial<GameState> = {}): GameState => ({ ...createInitialState(1), ...fields });
const line = (state: GameState, buy: BuyAmount = 1) => getGarageView(state, buy).lines[0]!;

/** Every Garage line unlocked. */
const allUnlocked = (fields: Partial<GameState> = {}): GameState =>
  withLineFields(withLineFields(start(fields), "scooter", { level: 1 }), "motorbike", { level: 1 });

describe("eraTitle", () => {
  it("numbers only repeated runs", () => {
    expect(eraTitle("Galaxy", 1)).toBe("Galaxy");
    expect(eraTitle("Galaxy", 2)).toBe("Galaxy 2");
  });
});

describe("incomeTexts", () => {
  it("tells a new player what to do", () => {
    expect(incomeTexts(getGarageView(start()))).toEqual({ auto: null, hand: null, hint: "Tap a vehicle to earn!" });
  });

  it("shows income by hand and by mechanics apart", () => {
    const byHand = withLineFields(start(), "bicycle", { repairsCompleted: 1 });
    expect(incomeTexts(getGarageView(byHand))).toMatchObject({ auto: null, hint: null, hand: expect.stringMatching(/^by hand \+\$.*\/s$/) as string });
    const both = withLineFields(withLineFields(start(), "bicycle", { level: 5, hasMechanic: true, repairing: true }), "scooter", { level: 1 });
    const texts = incomeTexts(getGarageView(both));
    expect(texts.auto).toMatch(/^\+\$.*\/s$/);
    expect(texts.hand).toMatch(/^by hand \+\$.*\/s$/);
    expect(texts.hint).toBeNull();
  });
});

describe("eraButtonTexts", () => {
  it("is only a name until the last Garage line is unlocked", () => {
    expect(eraButtonTexts(getGarageView(start()))).toEqual({ name: "GARAGE", count: null, active: false });
    expect(eraButtonTexts(getGarageView(allUnlocked()))).toEqual({ name: "GARAGE", count: null, active: true });
  });

  it("shows Blueprints and the run in later eras", () => {
    const moon3 = getGarageView({ ...createInitialState(1), ...eraState(2), blueprints: 17, lastEraRuns: 2 });
    expect(eraButtonTexts(moon3)).toEqual({ name: "MOON 3", count: "17", active: true });
  });
});

/** The lines of a later fixture era. */
function eraState(eraIndex: number): Pick<GameState, "eraIndex" | "lines"> {
  const ids = eraIndex === 1 ? ["cart", "van"] : ["rover", "lander"];
  const locked = createInitialState(1).lines.scooter!;
  return { eraIndex, lines: Object.fromEntries(ids.map((id, i) => [id, { ...locked, level: i === 0 ? 1 : 0 }])) };
}

describe("levelGainText", () => {
  it("is per repair without a mechanic, also at a bonus level", () => {
    expect(levelGainText(line(start()))).toEqual({ text: "+$2 / repair", bonus: null });
    expect(levelGainText(line(withLineFields(start(), "bicycle", { level: 9 })))).toMatchObject({ bonus: null });
  });

  it("is per second with a mechanic, with the bonus it reaches", () => {
    const at = (level: number, buy: BuyAmount = 1) =>
      levelGainText(line(withLineFields(start({ coins: 1e9 }), "bicycle", { level, hasMechanic: true, repairing: true }), buy));
    expect(at(5)).toMatchObject({ text: expect.stringMatching(/^\+\$.*\/s$/) as string, bonus: null });
    expect(at(8).bonus).toBeNull();
    expect(at(9).bonus).toBe(2);
    expect(at(9, 10).bonus).toBe(2);
    // Levels 25 and 50 (and more) at once multiply.
    expect(at(24, "max").bonus).toBeGreaterThanOrEqual(4);
  });
});

describe("goalStripData", () => {
  it("shows a thing to buy in orange, with the waiting time", () => {
    const saving = goalStripData(getGarageView(withLineFields(start({ coins: 40 }), "bicycle", { repairsCompleted: 1 })));
    expect(saving).toMatchObject({ key: "unlockLine:scooter", label: "Next: Unlock Scooter", have: 40, price: 100, affordable: false, look: "goal", call: null, opensSheet: false });
    expect(saving.wait).toMatch(/^~/);
    expect(goalStripData(getGarageView(start({ coins: 100 })))).toMatchObject({ label: "Unlock Scooter!", affordable: true, wait: null });
  });

  it("shows the next era in purple and invites a look", () => {
    const ready = goalStripData(getGarageView(allUnlocked({ coins: 250_000 })));
    expect(ready).toMatchObject({ label: "Move to the Workshop!", affordable: true, look: "house", call: "Tap to see what you get", opensSheet: true });
  });

  it("uses the rocket for eras in space", () => {
    const goal = (id: string) => ({ kind: "eraGoal" as const, id, name: "Go", cost: 1, canBuy: false, etaSeconds: null, saleOff: 0 });
    expect(goalStripData({ goal: goal("orbit:1"), coins: 0 }).look).toBe("rocket");
    expect(goalStripData({ goal: goal("galaxy:4"), coins: 0 }).look).toBe("rocket");
    expect(goalStripData({ goal: goal("launchPad:1"), coins: 0 }).look).toBe("house");
  });

  describe("help for a stuck player", () => {
    const goal = (kind: "unlockLine" | "eraGoal", id: string, name: string, canBuy = false) => ({ goal: { kind, id, name, cost: 100, canBuy, etaSeconds: 125, saleOff: 0 }, coins: 10 });
    const motorbike = goal("unlockLine", "motorbike", "Motorbike");
    const order = { lineId: "scooter", lineName: "Scooter", pays: 4500 };

    it("hints how long to save, with minutes rounded up", () => {
      const hint = (waitSeconds: number) => ({ kind: "hint" as const, waitSeconds });
      expect(goalStripData(motorbike, hint(125))).toMatchObject({ label: "Save 3 min for Motorbike!", icon: "piggy", price: 100, key: "unlockLine:motorbike" });
      expect(goalStripData(motorbike, hint(59)).label).toBe("Almost there: Motorbike!");
      expect(goalStripData(goal("eraGoal", "yard:1", "Move to the Yard"), hint(125)).label).toBe("Save 3 min for the Yard!");
      expect(goalStripData(goal("eraGoal", "moon:3", "Jump to Moon 3"), hint(125)).label).toBe("Save 3 min for the next Moon!");
    });

    it("offers a rush order, then shows how it runs", () => {
      expect(goalStripData(motorbike, { kind: "offer", ...order })).toMatchObject({ label: "Rush order: Scooter", offer: "Pays $4.5K", wait: null, icon: "rush" });
      const running = goalStripData(motorbike, { kind: "running", ...order, secondsLeft: 12, runSeconds: 20 });
      expect(running).toMatchObject({ offer: null, price: 4500, wait: "12 s" });
      expect(running.have / running.price).toBeCloseTo(0.4, 9);
    });

    it("a goal that can be bought always comes first", () => {
      const ready = goalStripData(goal("unlockLine", "motorbike", "Motorbike", true), { kind: "offer", ...order });
      expect(ready).toMatchObject({ label: "Unlock Motorbike!", offer: null, icon: "goal" });
    });
  });
});

describe("navPlaces", () => {
  it("puts the open buttons after the Shop in priority order, without gaps (user decision 2026-12-15)", () => {
    // Raid, Turbo, Capsule, Log.
    expect(navPlaces([false, false, false, false])).toEqual([null, null, null, null]);
    expect(navPlaces([true, false, false, false])).toEqual([1, null, null, null]);
    expect(navPlaces([true, true, false, true])).toEqual([1, 2, null, 3]);
    expect(navPlaces([true, true, true, true])).toEqual([1, 2, 3, 4]);
  });
});
