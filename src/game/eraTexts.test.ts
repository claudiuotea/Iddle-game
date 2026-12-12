import { describe, expect, it, vi } from "vitest";
import type { EraChangePreview } from "../core/eraChange";
import { blueprintsText, depositLocks, journeyTexts, moveTexts, stampText, welcomeTexts } from "./eraTexts";

vi.mock("../content", () => import("../content/fixture"));

const GARAGE = { index: 0, id: "garage", run: 1 };
const YARD = { index: 1, id: "yard", run: 1 };
const MOON = (run: number) => ({ index: 2, id: "moon", run });

/** The first move, paid with money to spare. */
const READY: EraChangePreview = {
  canChange: true,
  cost: 250_000,
  missingCoins: 0,
  etaSeconds: 0,
  from: GARAGE,
  to: YARD,
  blueprints: 6,
  minBlueprints: 5,
  maxBlueprints: 10,
  blueprintsAfter: 6,
  bonusBefore: 0,
  bonusAfter: 0.3,
  incomeFactor: 1.3,
  nextBlueprintSeconds: 372,
  leftover: 60_000,
  carryLimit: 2500,
  carried: 2500,
};
const move = (fields: Partial<EraChangePreview> = {}) => {
  const p = { ...READY, ...fields };
  return moveTexts({ ...p, incomeFactor: (1 + p.bonusAfter) / (1 + p.bonusBefore) });
};
const SAVING = { canChange: false, missingCoins: 100_000, etaSeconds: 240, blueprints: 5, bonusAfter: 0.25, leftover: 0, carried: 0 };

describe("moveTexts", () => {
  it("promises exact numbers when the move can be paid", () => {
    expect(move()).toEqual({
      repeat: false,
      route: "GARAGE → YARD",
      news: "The last stop. Or is it?",
      blueprints: "+6 Blueprints",
      bonus: "All income +30%, forever",
      wait: "Next Blueprint in about 6m 12s. Or go now!",
      jump: null,
      money: "$2.5K",
      moneyNote: "After paying: $2.5K of $60K fits in the van",
      staysHeader: "STAYS IN THE GARAGE",
      fresh: "You won't come back here. You start fresh with new vehicles!",
      confirm: "GET MOVING!",
      price: "$250K",
      missing: null,
    });
  });

  it("is a preview with minimums while money is missing", () => {
    expect(move(SAVING)).toMatchObject({
      blueprints: "+5 Blueprints or more",
      bonus: "At least +25% income, forever",
      wait: null,
      money: "Up to $2.5K",
      moneyNote: "The van has room for $2.5K",
      missing: "You need $100K more (about 4m 00s)",
    });
    expect(move({ ...SAVING, bonusBefore: 0.25, bonusAfter: 0.5 }).bonus).toBe("All income +25% → at least +50%, forever");
  });

  it("names no waiting time without income", () => {
    expect(move({ ...SAVING, etaSeconds: null }).missing).toBe("You need $100K more");
    expect(move({ nextBlueprintSeconds: null }).wait).toBe("Earn more for another Blueprint. Or go now!");
  });

  it("says when waiting gives nothing more", () => {
    expect(move({ blueprints: 10, nextBlueprintSeconds: null }).wait).toBe("All Garage Blueprints earned. Time to go!");
    expect(move({ ...SAVING, blueprints: 10 }).blueprints).toBe("+10 Blueprints");
  });

  it("never waits zero seconds", () => {
    expect(move({ nextBlueprintSeconds: 0.01 }).wait).toMatch(/about 1 ?s\./);
  });

  it("explains the money: everything, part of it, or none", () => {
    expect(move({ leftover: 1200, carried: 1200 })).toMatchObject({ money: "$1.2K", moneyNote: "All of it fits in the van (limit $2.5K)" });
    expect(move({ leftover: 0, carried: 0 })).toMatchObject({ money: "$0", moneyNote: "The van has room for $2.5K" });
  });

  it("never calls a small jump ×1", () => {
    const jump = (bonusBefore: number, bonusAfter: number) => move({ from: MOON(2), to: MOON(3), maxBlueprints: null, bonusBefore, bonusAfter }).jump;
    expect(jump(40, 40.3)).toBe("This jump: all income +0.7%");
    expect(jump(1, 1.2)).toBe("This jump: all income ×1.1");
    expect(jump(50_000, 50_000.3)).toBeNull();
  });

  it("is shorter for another run of the last era, and says what the jump does", () => {
    expect(move({ from: MOON(2), to: MOON(3), maxBlueprints: null, bonusBefore: 1, bonusAfter: 1.5 })).toMatchObject({
      repeat: true,
      route: "MOON 2 → MOON 3",
      news: null,
      jump: "This jump: all income ×1.25",
      confirm: "JUMP!",
      staysHeader: "STAYS ON THE MOON",
    });
    expect(move({ ...SAVING, from: MOON(1), to: MOON(2), maxBlueprints: null }).jump).toBeNull();
  });

  it("never talks about losing something", () => {
    for (const texts of [move(), move(SAVING), move({ from: MOON(1), to: MOON(2) })]) {
      expect(JSON.stringify(texts)).not.toMatch(/\blos[et]/i);
    }
  });
});

describe("arriving", () => {
  it("welcomes to a place, and counts jumps", () => {
    expect(welcomeTexts(YARD)).toEqual({ small: "WELCOME TO THE", big: "YARD", under: "Era 2 of 3" });
    expect(welcomeTexts(MOON(2))).toEqual({ small: "WELCOME TO", big: "MOON 2", under: "1 jump" });
    expect(welcomeTexts(MOON(3)).under).toBe("2 jumps");
  });

  it("stamps the bonus, with the old one when there was one", () => {
    expect(stampText(0, 0.3)).toBe("+30% income, forever");
    expect(stampText(0.3, 0.7)).toBe("+30% → +70% income, forever");
  });

  it("knows one Blueprint from many", () => {
    expect(blueprintsText(1)).toBe("1 Blueprint");
    expect(blueprintsText(6)).toBe("6 Blueprints");
  });
});

describe("journeyTexts", () => {
  const at = (index: number, name: string, run: number, blueprints: number) =>
    journeyTexts({ era: { index, name, run, count: 3, phrase: { the: "", in: "" } }, blueprints, incomeBonus: blueprints * 0.05 });

  it("starts without Blueprints", () => {
    expect(at(0, "Garage", 1, 0)).toEqual({
      subtitle: "Era 1 of 3 · Garage",
      blueprints: "No Blueprints yet",
      bonus: "The first move brings some.",
      each: "Each Blueprint: +5% to all income, forever",
      nodes: [
        { name: "Garage", mark: "1", state: "now" },
        { name: "Yard", mark: "2", state: "later" },
        { name: "Moon", mark: "∞", state: "later" },
      ],
    });
  });

  it("marks the way behind and counts the jumps", () => {
    const texts = at(2, "Moon", 3, 12);
    expect(texts).toMatchObject({ subtitle: "Moon 3 · 2 jumps", blueprints: "12 Blueprints", bonus: "+60% income, forever" });
    expect(texts.nodes.map((n) => n.mark)).toEqual(["✓", "✓", "∞"]);
    expect(texts.nodes.map((n) => n.state)).toEqual(["done", "done", "now"]);
  });
});

describe("depositLocks", () => {
  it("has no locks when every level opens in the first era", () => {
    expect(depositLocks(0, 0)).toEqual([null, null, null, null, null, null]);
  });
});
