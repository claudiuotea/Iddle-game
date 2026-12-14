import { describe, expect, it } from "vitest";
import { CONTENT } from "../content";
import { getCapsule } from "./capsule";
import { repairCost, repairLine } from "./defense";
import { changeEra } from "./eraChange";
import { startState, typicalStart } from "./eraStart";
import { getHelp } from "./help";
import { normalState } from "./modifiers";
import { creditAway } from "./offline";
import { roundPrice } from "./price";
import { lineStats, playIncomePerSecond, tick } from "./production";
import { startRaid } from "./raid";
import { currentEra, type GameState } from "./state";
import { deepFreeze, ok } from "./testing";
import { getTurbo } from "./turbo";

const D = CONTENT.defense;

/** An era with its first two lines automated (seed fixed). */
function inEra(era: string, fields: Partial<GameState> = {}): GameState {
  const s = startState(1, typicalStart(era, CONTENT), CONTENT);
  const lines = Object.fromEntries(
    currentEra(s).lines.map((l, i) => [l.id, i < 2 ? { ...s.lines[l.id]!, level: 40, hasMechanic: true, repairing: true } : s.lines[l.id]!]),
  );
  return { ...s, lines, energy: { amount: 30, refillSeconds: 0 }, ...fields };
}
const launchPad = (fields: Partial<GameState> = {}) => inEra("launchPad", fields);
const damaged = (s: GameState, lineId = currentEra(s).lines[0]!.id): GameState => ({ ...s, defense: { ...s.defense, damagedLineId: lineId } });

describe("damage and repair (M6b §3.4, AC 8)", () => {
  it("a damaged line pays half in play and away; the other lines don't change", () => {
    const s = launchPad();
    const [first, second] = currentEra(s).lines.map((l) => l.id);
    const hurt = damaged(s, first);
    expect(lineStats(hurt, first!).payPerRepair).toBeCloseTo(lineStats(s, first!).payPerRepair * D.damagedPay, 9);
    expect(lineStats(hurt, second!).payPerRepair).toBe(lineStats(s, second!).payPerRepair);
    const income = (x: GameState) => tick(x, 600).coins - x.coins;
    const away = (x: GameState) => creditAway(x, 3600).earned;
    const firstShare = lineStats(s, first!).incomePerSecond / (lineStats(s, first!).incomePerSecond + lineStats(s, second!).incomePerSecond);
    expect(income(hurt) / income(s)).toBeCloseTo(1 - firstShare * (1 - D.damagedPay), 2);
    expect(away(hurt) / away(s)).toBeCloseTo(1 - firstShare * (1 - D.damagedPay), 2);
    expect(away(hurt)).toBeLessThan(away(s));
  });

  it("rewards and the repair price ignore damage: raid loot, capsule, coin bag, sale, rush order", () => {
    for (const era of ["launchPad", "orbit"]) {
      const s = inEra(era, { help: { stuckSeconds: 1e6, pauseSeconds: 0, order: null } });
      const hurt = damaged(s);
      expect(ok(startRaid(hurt, "safe")).raid!.unit, era).toBe(ok(startRaid(s, "safe")).raid!.unit);
      expect(getCapsule(hurt).flights, era).toEqual(getCapsule(s).flights);
      expect(getTurbo(hurt).bag, era).toEqual(getTurbo(s).bag);
      expect(getTurbo(hurt).sale.maxSaving, era).toBe(getTurbo(s).sale.maxSaving);
      expect(getHelp(hurt), era).toEqual(getHelp(s));
      expect(getHelp(s).kind, era).toBe("offer");
      expect(repairCost(hurt), era).toBe(repairCost(s));
    }
  });

  it("normalState has no boost and no damage", () => {
    const s = damaged(launchPad({ turbo: { ...launchPad().turbo, boostSeconds: 50 } }));
    expect(normalState(s).turbo.boostSeconds).toBe(0);
    expect(normalState(s).defense.damagedLineId).toBeNull();
    const plain = launchPad();
    expect(normalState(plain)).toBe(plain);
  });

  it("costs 15 minutes of normal income, rounded like every price", () => {
    const s = damaged(launchPad());
    expect(repairCost(s)).toBe(roundPrice(playIncomePerSecond(launchPad()) * D.repairIncomeSeconds));
    expect(D.repairIncomeSeconds).toBe(900);
  });

  it("repairLine pays and clears the damage, or says why it can't", () => {
    const s = deepFreeze(damaged(launchPad({ coins: 0 })));
    const lineId = s.defense.damagedLineId!;
    const cost = repairCost(s);
    expect(cost).toBeGreaterThan(0);
    expect(repairLine(launchPad())).toEqual({ ok: false, reason: "nothingDamaged" });
    expect(repairLine({ ...s, coins: cost * 0.99 })).toEqual({ ok: false, reason: "notEnoughCoins" });
    const r = repairLine({ ...s, coins: cost * 3 });
    expect(r).toEqual({ ok: true, state: { ...s, coins: cost * 3 - cost, defense: { ...s.defense, damagedLineId: null } }, events: [{ type: "lineRepaired", lineId, cost }] });
  });

  it("an era change ends the damage", () => {
    const s = damaged(launchPad({ coins: currentEra(launchPad()).goal.cost }));
    expect(ok(changeEra(s)).defense.damagedLineId).toBeNull();
  });
});
